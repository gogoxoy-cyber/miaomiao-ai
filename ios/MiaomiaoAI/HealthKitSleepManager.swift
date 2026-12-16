import Foundation
import HealthKit

final class HealthKitSleepManager {
    static let shared = HealthKitSleepManager()
    private let store = HKHealthStore()

    var isAvailable: Bool {
        HKHealthStore.isHealthDataAvailable()
    }

    private struct TimeSpan {
        var start: TimeInterval
        var end: TimeInterval
    }

    /// Merge overlapping or adjacent time intervals so multi-source HealthKit samples are NEVER double-counted.
    private func mergeIntervals(_ spans: [TimeSpan]) -> [TimeSpan] {
        let valid = spans.filter { $0.end > $0.start }.sorted { $0.start < $1.start }
        guard !valid.isEmpty else { return [] }
        var merged: [TimeSpan] = [valid[0]]
        for cur in valid.dropFirst() {
            let lastIdx = merged.count - 1
            if cur.start <= merged[lastIdx].end {
                if cur.end > merged[lastIdx].end {
                    merged[lastIdx].end = cur.end
                }
            } else {
                merged.append(cur)
            }
        }
        return merged
    }

    /// Subtract `mask` intervals from `source` intervals so higher-priority sleep stages take precedence over overlaps.
    private func subtractIntervals(_ source: [TimeSpan], minus mask: [TimeSpan]) -> [TimeSpan] {
        let cleanSrc = mergeIntervals(source)
        let cleanMask = mergeIntervals(mask)
        guard !cleanSrc.isEmpty, !cleanMask.isEmpty else { return cleanSrc }

        var result: [TimeSpan] = []
        for s in cleanSrc {
            var remaining: [TimeSpan] = [s]
            for m in cleanMask {
                if m.end <= s.start { continue }
                if m.start >= s.end { break }
                var nextRemaining: [TimeSpan] = []
                for r in remaining {
                    if m.end <= r.start || m.start >= r.end {
                        nextRemaining.append(r)
                    } else {
                        if m.start > r.start {
                            nextRemaining.append(TimeSpan(start: r.start, end: m.start))
                        }
                        if m.end < r.end {
                            nextRemaining.append(TimeSpan(start: m.end, end: r.end))
                        }
                    }
                }
                remaining = nextRemaining
                if remaining.isEmpty { break }
            }
            result.append(contentsOf: remaining)
        }
        return result
    }

    private func totalSeconds(_ spans: [TimeSpan]) -> TimeInterval {
        mergeIntervals(spans).reduce(0) { $0 + ($1.end - $1.start) }
    }

    func fetchHealthSummary(completion: @escaping ([String: Any]) -> Void) {
        guard isAvailable else {
            completion([
                "ok": false,
                "available": false,
                "error": "当前设备不支持 Apple 健康数据读取"
            ])
            return
        }

        var readTypes = Set<HKObjectType>()
        if let sleepType = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) {
            readTypes.insert(sleepType)
        }
        if let stepType = HKObjectType.quantityType(forIdentifier: .stepCount) {
            readTypes.insert(stepType)
        }
        if let distType = HKObjectType.quantityType(forIdentifier: .distanceWalkingRunning) {
            readTypes.insert(distType)
        }
        if let energyType = HKObjectType.quantityType(forIdentifier: .activeEnergyBurned) {
            readTypes.insert(energyType)
        }

        guard !readTypes.isEmpty else {
            completion([
                "ok": false,
                "available": false,
                "error": "无法初始化 Apple 健康数据类型"
            ])
            return
        }

        store.requestAuthorization(toShare: nil, read: readTypes) { _, error in
            if let error = error {
                completion([
                    "ok": false,
                    "available": true,
                    "error": "请求苹果健康授权失败：\(error.localizedDescription)"
                ])
                return
            }

            let cal = Calendar.current
            let now = Date()
            let startOfToday = cal.startOfDay(for: now)
            let start7Days = cal.date(byAdding: .day, value: -6, to: startOfToday) ?? startOfToday
            let sleepQueryStart = cal.date(byAdding: .hour, value: -18, to: start7Days) ?? start7Days

            let dayFmt = DateFormatter()
            dayFmt.locale = Locale(identifier: "en_US_POSIX")
            dayFmt.dateFormat = "yyyy-MM-dd"

            let timeFmt = DateFormatter()
            timeFmt.locale = Locale(identifier: "en_US_POSIX")
            timeFmt.dateFormat = "HH:mm"

            var stepsByDay: [String: Int] = [:]
            var distanceByDay: [String: Double] = [:]
            var kcalByDay: [String: Double] = [:]
            var sleepNights: [[String: Any]] = []

            let group = DispatchGroup()

            // 1. Daily step count (last 7 days)
            group.enter()
            self.fetchDailyTotals(
                identifier: .stepCount,
                unit: .count(),
                startDate: start7Days,
                endDate: now,
                anchor: startOfToday,
                dayFormatter: dayFmt
            ) { map in
                for (day, val) in map {
                    stepsByDay[day] = Int(round(val))
                }
                group.leave()
            }

            // 2. Daily walking+running distance in km (last 7 days)
            group.enter()
            self.fetchDailyTotals(
                identifier: .distanceWalkingRunning,
                unit: HKUnit.meterUnit(with: .kilo),
                startDate: start7Days,
                endDate: now,
                anchor: startOfToday,
                dayFormatter: dayFmt
            ) { map in
                for (day, val) in map {
                    distanceByDay[day] = (val * 100).rounded() / 100
                }
                group.leave()
            }

            // 3. Daily active energy in kcal (last 7 days)
            group.enter()
            self.fetchDailyTotals(
                identifier: .activeEnergyBurned,
                unit: .kilocalorie(),
                startDate: start7Days,
                endDate: now,
                anchor: startOfToday,
                dayFormatter: dayFmt
            ) { map in
                for (day, val) in map {
                    kcalByDay[day] = (val * 10).rounded() / 10
                }
                group.leave()
            }

            // 4. Sleep analysis (last 7 nights, interval-deduplicated to match Apple Health accurately)
            group.enter()
            self.fetchRecentSleepNights(
                startDate: sleepQueryStart,
                endDate: now,
                dayFormatter: dayFmt,
                timeFormatter: timeFmt
            ) { nights in
                sleepNights = nights
                group.leave()
            }

            group.notify(queue: .main) {
                var dailyStepsList: [[String: Any]] = []
                for offset in 0..<7 {
                    guard let dayDate = cal.date(byAdding: .day, value: -offset, to: startOfToday) else { continue }
                    let key = dayFmt.string(from: dayDate)
                    dailyStepsList.append([
                        "date": key,
                        "steps": stepsByDay[key] ?? 0,
                        "distanceKm": distanceByDay[key] ?? 0.0,
                        "activeKcal": kcalByDay[key] ?? 0.0
                    ])
                }

                let todayKey = dayFmt.string(from: startOfToday)
                let todaySteps = stepsByDay[todayKey] ?? 0
                let todayDistanceKm = distanceByDay[todayKey] ?? 0.0
                let todayActiveKcal = kcalByDay[todayKey] ?? 0.0

                let hasAnySteps = dailyStepsList.contains { ($0["steps"] as? Int ?? 0) > 0 }
                let hasAnySleep = !sleepNights.isEmpty
                var hint: String? = nil
                if !hasAnySteps && !hasAnySleep {
                    hint = "未从苹果健康读到近7天睡眠或步数数据。请前往手机「设置 → 健康 → 数据访问权限与设备 → 贝和团」确认开启「睡眠」与「步数」读取，或确认 iPhone「健康」App 里已有记录。"
                } else if !hasAnySleep {
                    hint = "已成功读取苹果健康步数（今日 \(todaySteps) 步），但近 7 天暂无苹果睡眠样本（可在「健康 → 睡眠」开启睡眠跟踪或手动记录）。"
                }

                var result: [String: Any] = [
                    "ok": true,
                    "available": true,
                    "todayDate": todayKey,
                    "todaySteps": todaySteps,
                    "todayDistanceKm": todayDistanceKm,
                    "todayActiveKcal": todayActiveKcal,
                    "dailySteps": dailyStepsList,
                    "sleepRecords": sleepNights
                ]
                if let hint = hint {
                    result["hint"] = hint
                }
                completion(result)
            }
        }
    }

    private func fetchDailyTotals(
        identifier: HKQuantityTypeIdentifier,
        unit: HKUnit,
        startDate: Date,
        endDate: Date,
        anchor: Date,
        dayFormatter: DateFormatter,
        completion: @escaping ([String: Double]) -> Void
    ) {
        guard let qType = HKObjectType.quantityType(forIdentifier: identifier) else {
            completion([:])
            return
        }
        let predicate = HKQuery.predicateForSamples(withStart: startDate, end: endDate, options: .strictStartDate)
        let interval = DateComponents(day: 1)
        let query = HKStatisticsCollectionQuery(
            quantityType: qType,
            quantitySamplePredicate: predicate,
            options: .cumulativeSum,
            anchorDate: anchor,
            intervalComponents: interval
        )
        query.initialResultsHandler = { _, results, _ in
            var map: [String: Double] = [:]
            results?.enumerateStatistics(from: startDate, to: endDate) { stats, _ in
                let key = dayFormatter.string(from: stats.startDate)
                let val = stats.sumQuantity()?.doubleValue(for: unit) ?? 0.0
                map[key] = val
            }
            completion(map)
        }
        store.execute(query)
    }

    private func fetchRecentSleepNights(
        startDate: Date,
        endDate: Date,
        dayFormatter: DateFormatter,
        timeFormatter: DateFormatter,
        completion: @escaping ([[String: Any]]) -> Void
    ) {
        guard let sleepType = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) else {
            completion([])
            return
        }
        let predicate = HKQuery.predicateForSamples(withStart: startDate, end: endDate, options: [])
        let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)
        let query = HKSampleQuery(sampleType: sleepType, predicate: predicate, limit: HKObjectQueryNoLimit, sortDescriptors: [sort]) { _, samples, _ in
            guard let categorySamples = samples as? [HKCategorySample], !categorySamples.isEmpty else {
                completion([])
                return
            }

            struct NightBucket {
                var deepSpans: [TimeSpan] = []
                var remSpans: [TimeSpan] = []
                var coreSpans: [TimeSpan] = []
                var unspecifiedSpans: [TimeSpan] = []
                var awakeSpans: [TimeSpan] = []
                var inBedSpans: [TimeSpan] = []
                var sourceNames: Set<String> = []
            }

            var buckets: [String: NightBucket] = [:]
            let cal = Calendar.current

            for sample in categorySamples {
                guard sample.endDate > sample.startDate else { continue }
                // Match Apple Health's 18:00-to-18:00 sleep day boundary using sample midpoint/end shifted +6h
                let shiftedDate = cal.date(byAdding: .hour, value: 6, to: sample.endDate) ?? sample.endDate
                let dayKey = dayFormatter.string(from: shiftedDate)
                let span = TimeSpan(start: sample.startDate.timeIntervalSince1970, end: sample.endDate.timeIntervalSince1970)

                var bucket = buckets[dayKey] ?? NightBucket()
                let srcName = sample.sourceRevision.source.name
                if !srcName.isEmpty {
                    bucket.sourceNames.insert(srcName)
                }

                if #available(iOS 16.0, *) {
                    switch sample.value {
                    case HKCategoryValueSleepAnalysis.inBed.rawValue:
                        bucket.inBedSpans.append(span)
                    case HKCategoryValueSleepAnalysis.asleepDeep.rawValue:
                        bucket.deepSpans.append(span)
                    case HKCategoryValueSleepAnalysis.asleepREM.rawValue:
                        bucket.remSpans.append(span)
                    case HKCategoryValueSleepAnalysis.asleepCore.rawValue:
                        bucket.coreSpans.append(span)
                    case HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue:
                        bucket.unspecifiedSpans.append(span)
                    case HKCategoryValueSleepAnalysis.awake.rawValue:
                        bucket.awakeSpans.append(span)
                    default:
                        break
                    }
                } else {
                    if sample.value == HKCategoryValueSleepAnalysis.inBed.rawValue {
                        bucket.inBedSpans.append(span)
                    } else if sample.value == HKCategoryValueSleepAnalysis.asleep.rawValue {
                        bucket.unspecifiedSpans.append(span)
                    } else if sample.value == HKCategoryValueSleepAnalysis.awake.rawValue {
                        bucket.awakeSpans.append(span)
                    }
                }

                buckets[dayKey] = bucket
            }

            let sortedKeys = buckets.keys.sorted(by: >).prefix(7)
            var nights: [[String: Any]] = []

            for key in sortedKeys {
                guard let b = buckets[key] else { continue }

                // Step 1: Merge each stage independently so multi-source overlaps NEVER double-count.
                let deepMerged = self.mergeIntervals(b.deepSpans)
                let remRaw = self.mergeIntervals(b.remSpans)
                let coreRaw = self.mergeIntervals(b.coreSpans)
                let unspecMerged = self.mergeIntervals(b.unspecifiedSpans)
                let awakeRaw = self.mergeIntervals(b.awakeSpans)
                let inBedMerged = self.mergeIntervals(b.inBedSpans)

                // Step 2: Disjoint stage partitioning (Deep > REM > Core) so stage sums equal total asleep exactly.
                let remClean = self.subtractIntervals(remRaw, minus: deepMerged)
                let deepAndRem = self.mergeIntervals(deepMerged + remClean)
                let coreClean = self.subtractIntervals(coreRaw, minus: deepAndRem)
                let stagedAsleep = self.mergeIntervals(deepAndRem + coreClean)

                let hasStageData = !stagedAsleep.isEmpty

                // If Apple Watch/wearable provided sleep stages, DO NOT double-add coarse asleepUnspecified;
                // only add non-overlapping unspecified segments if there are no stages at all.
                let asleepIntervals: [TimeSpan]
                if hasStageData {
                    asleepIntervals = stagedAsleep
                } else if !unspecMerged.isEmpty {
                    asleepIntervals = unspecMerged
                } else {
                    // Only inBed recorded (e.g., iPhone Bedtime without wearable)
                    asleepIntervals = []
                }

                let deepMin = Int(round(self.totalSeconds(deepMerged) / 60.0))
                let remMin = Int(round(self.totalSeconds(remClean) / 60.0))
                let coreMin = Int(round(self.totalSeconds(coreClean) / 60.0))

                // Awake segments only count if they don't overlap actual sleep and sit inside the sleep window.
                let awakeClean = self.subtractIntervals(awakeRaw, minus: asleepIntervals)

                let asleepSec = self.totalSeconds(asleepIntervals)
                let unionInBed = self.mergeIntervals(inBedMerged + asleepIntervals + awakeClean)
                let inBedSec = self.totalSeconds(unionInBed)

                let asleepMin: Int
                let inBedMin: Int
                if asleepSec > 0 {
                    asleepMin = Int(round(asleepSec / 60.0))
                    inBedMin = max(asleepMin, Int(round(inBedSec / 60.0)))
                } else if inBedSec > 0 {
                    // Pure inBed fallback (no asleep samples at all)
                    inBedMin = Int(round(inBedSec / 60.0))
                    asleepMin = inBedMin
                } else {
                    continue
                }

                // Anchor bedTime/wakeTime on actual sleep spans (fallback to unionInBed) so random gaps don't distort bed/wake
                let anchorSpans = !asleepIntervals.isEmpty ? asleepIntervals : unionInBed
                guard let firstSpan = anchorSpans.first, let lastSpan = anchorSpans.last else { continue }

                // Count awake episodes strictly between sleep start and sleep end (ignore trailing morning awake)
                let midAwake = awakeClean.filter { $0.start >= firstSpan.start && $0.end <= lastSpan.end }
                let awakeMin = Int(round(self.totalSeconds(midAwake) / 60.0))
                let awakeCount = midAwake.count

                let bedDate = Date(timeIntervalSince1970: firstSpan.start)
                let wakeDate = Date(timeIntervalSince1970: lastSpan.end)
                let sourceLabel = b.sourceNames.sorted().prefix(2).joined(separator: " / ")

                nights.append([
                    "date": key,
                    "bedTime": timeFormatter.string(from: bedDate),
                    "wakeTime": timeFormatter.string(from: wakeDate),
                    "inBedMinutes": inBedMin,
                    "asleepMinutes": asleepMin,
                    "deepMinutes": hasStageData ? deepMin : 0,
                    "coreMinutes": hasStageData ? coreMin : 0,
                    "remMinutes": hasStageData ? remMin : 0,
                    "awakeMinutes": awakeMin,
                    "awakeCount": awakeCount,
                    "hasStageData": hasStageData,
                    "sourceName": sourceLabel
                ])
            }
            completion(nights)
        }
        store.execute(query)
    }
}
