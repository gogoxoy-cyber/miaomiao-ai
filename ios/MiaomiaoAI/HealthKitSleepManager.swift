import Foundation
import HealthKit

final class HealthKitSleepManager {
    static let shared = HealthKitSleepManager()
    private let store = HKHealthStore()

    var isAvailable: Bool {
        HKHealthStore.isHealthDataAvailable()
    }

    func fetchLastNightSleep(completion: @escaping ([String: Any]?) -> Void) {
        guard isAvailable,
              let sleepType = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) else {
            completion(nil)
            return
        }

        store.requestAuthorization(toShare: nil, read: [sleepType]) { granted, _ in
            guard granted else {
                completion(nil)
                return
            }

            let now = Date()
            let yesterday = Calendar.current.date(byAdding: .hour, value: -36, to: now) ?? now
            let predicate = HKQuery.predicateForSamples(withStart: yesterday, end: now, options: .strictStartDate)
            let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)

            let query = HKSampleQuery(sampleType: sleepType, predicate: predicate, limit: HKObjectQueryNoLimit, sortDescriptors: [sort]) { _, samples, _ in
                guard let categorySamples = samples as? [HKCategorySample], !categorySamples.isEmpty else {
                    completion(nil)
                    return
                }

                var inBedSec: TimeInterval = 0
                var asleepSec: TimeInterval = 0
                var deepSec: TimeInterval = 0
                var remSec: TimeInterval = 0
                var awakeCount = 0

                for sample in categorySamples {
                    let dur = sample.endDate.timeIntervalSince(sample.startDate)
                    if #available(iOS 16.0, *) {
                        switch sample.value {
                        case HKCategoryValueSleepAnalysis.inBed.rawValue:
                            inBedSec += dur
                        case HKCategoryValueSleepAnalysis.asleepDeep.rawValue:
                            deepSec += dur
                            asleepSec += dur
                        case HKCategoryValueSleepAnalysis.asleepREM.rawValue:
                            remSec += dur
                            asleepSec += dur
                        case HKCategoryValueSleepAnalysis.asleepCore.rawValue,
                             HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue:
                            asleepSec += dur
                        case HKCategoryValueSleepAnalysis.awake.rawValue:
                            awakeCount += 1
                        default:
                            break
                        }
                    } else {
                        if sample.value == HKCategoryValueSleepAnalysis.inBed.rawValue {
                            inBedSec += dur
                        } else if sample.value == HKCategoryValueSleepAnalysis.asleep.rawValue {
                            asleepSec += dur
                        } else if sample.value == HKCategoryValueSleepAnalysis.awake.rawValue {
                            awakeCount += 1
                        }
                    }
                }

                let asleepMin = Int(round(asleepSec / 60))
                let inBedMin = max(asleepMin, Int(round(inBedSec / 60)))
                let deepMin = Int(round(deepSec / 60))
                let remMin = Int(round(remSec / 60))

                let formatter = DateFormatter()
                formatter.dateFormat = "yyyy-MM-dd"
                let timeFmt = DateFormatter()
                timeFmt.dateFormat = "HH:mm"

                let payload: [String: Any] = [
                    "date": formatter.string(from: now),
                    "bedTime": timeFmt.string(from: categorySamples.first!.startDate),
                    "wakeTime": timeFmt.string(from: categorySamples.last!.endDate),
                    "inBedMinutes": inBedMin,
                    "asleepMinutes": asleepMin,
                    "deepMinutes": deepMin > 0 ? deepMin : Int(Double(asleepMin) * 0.22),
                    "remMinutes": remMin > 0 ? remMin : Int(Double(asleepMin) * 0.20),
                    "awakeCount": awakeCount,
                ]
                completion(payload)
            }
            self.store.execute(query)
        }
    }
}
