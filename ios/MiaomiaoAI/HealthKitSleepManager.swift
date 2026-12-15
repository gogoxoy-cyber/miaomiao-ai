import Foundation
import HealthKit

final class HealthKitSleepManager {
    static let shared = HealthKitSleepManager()
    private let store = HKHealthStore()

    var isAvailable: Bool {
        HKHealthStore.isHealthDataAvailable()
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
            let sleepQueryStart = cal.date(byAdding: .hour, value: -12, to: start7Days) ?? start7Days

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

            // 4. Sleep analysis (last 7 nights)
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
                    hint = "已成功读取苹果健康步数（今日 \(todaySteps) 步），但近 7 天暂无苹果睡眠样本（可在「健康 → 睡眠」开启睡眠跟踪或用截图/手动补充）。"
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
                var earliestStart: Date
                var latestEnd: Date
                var inBedSec: TimeInterval = 0
                var asleepSec: TimeInterval = 0
                var deepSec: TimeInterval = 0
                var remSec: TimeInterval = 0
                var awakeCount: Int = 0
            }

            var buckets: [String: NightBucket] = [:]
            let cal = Calendar.current

            for sample in categorySamples {
                // Shift by +6h so segments starting >= 18:00 belong to the next morning's wake date.
                let shiftedDate = cal.date(byAdding: .hour, value: 6, to: sample.endDate) ?? sample.endDate
                let dayKey = dayFormatter.string(from: shiftedDate)
                let dur = max(0, sample.endDate.timeIntervalSince(sample.startDate))

                var bucket = buckets[dayKey] ?? NightBucket(earliestStart: sample.startDate, latestEnd: sample.endDate)
                if sample.startDate < bucket.earliestStart { bucket.earliestStart = sample.startDate }
                if sample.endDate > bucket.latestEnd { bucket.latestEnd = sample.endDate }

                if #available(iOS 16.0, *) {
                    switch sample.value {
                    case HKCategoryValueSleepAnalysis.inBed.rawValue:
                        bucket.inBedSec += dur
                    case HKCategoryValueSleepAnalysis.asleepDeep.rawValue:
                        bucket.deepSec += dur
                        bucket.asleepSec += dur
                    case HKCategoryValueSleepAnalysis.asleepREM.rawValue:
                        bucket.remSec += dur
                        bucket.asleepSec += dur
                    case HKCategoryValueSleepAnalysis.asleepCore.rawValue,
                         HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue:
                        bucket.asleepSec += dur
                    case HKCategoryValueSleepAnalysis.awake.rawValue:
                        bucket.awakeCount += 1
                    default:
                        break
                    }
                } else {
                    if sample.value == HKCategoryValueSleepAnalysis.inBed.rawValue {
                        bucket.inBedSec += dur
                    } else if sample.value == HKCategoryValueSleepAnalysis.asleep.rawValue {
                        bucket.asleepSec += dur
                    } else if sample.value == HKCategoryValueSleepAnalysis.awake.rawValue {
                        bucket.awakeCount += 1
                    }
                }

                buckets[dayKey] = bucket
            }

            let sortedKeys = buckets.keys.sorted(by: >).prefix(7)
            var nights: [[String: Any]] = []
            for key in sortedKeys {
                guard let b = buckets[key] else { continue }
                var asleepMin = Int(round(b.asleepSec / 60))
                let inBedRawMin = Int(round(b.inBedSec / 60))
                if asleepMin == 0 && inBedRawMin > 0 {
                    asleepMin = max(1, Int(round(Double(inBedRawMin) * 0.90)))
                }
                if asleepMin <= 0 { continue }
                let inBedMin = max(asleepMin, inBedRawMin)
                let deepMin = b.deepSec > 0 ? Int(round(b.deepSec / 60)) : Int(round(Double(asleepMin) * 0.22))
                let remMin = b.remSec > 0 ? Int(round(b.remSec / 60)) : Int(round(Double(asleepMin) * 0.20))

                nights.append([
                    "date": key,
                    "bedTime": timeFormatter.string(from: b.earliestStart),
                    "wakeTime": timeFormatter.string(from: b.latestEnd),
                    "inBedMinutes": inBedMin,
                    "asleepMinutes": asleepMin,
                    "deepMinutes": deepMin,
                    "remMinutes": remMin,
                    "awakeCount": b.awakeCount
                ])
            }
            completion(nights)
        }
        store.execute(query)
    }
}
