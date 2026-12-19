import Foundation
import UserNotifications
import WebKit

final class NotificationManager: NSObject, UNUserNotificationCenterDelegate {
    static let shared = NotificationManager()

    private override init() {
        super.init()
    }

    func configureDelegate() {
        UNUserNotificationCenter.current().delegate = self
    }

    // Show notification banner & play sound even when the app is in the foreground
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound, .badge])
    }

    func handleMessage(_ body: Any, webView: WKWebView?) {
        guard let dict = body as? [String: Any],
              let action = dict["action"] as? String else {
            return
        }

        let center = UNUserNotificationCenter.current()

        switch action {
        case "requestPermission":
            center.requestAuthorization(options: [.alert, .sound, .badge]) { [weak webView] granted, _ in
                self.dispatchEvent(["type": "permission", "granted": granted], webView: webView)
            }

        case "cancel":
            if let id = dict["id"] as? String, !id.isEmpty {
                center.removePendingNotificationRequests(withIdentifiers: [id])
                center.removeDeliveredNotifications(withIdentifiers: [id])
            }

        case "scheduleDaily":
            guard let id = dict["id"] as? String, !id.isEmpty,
                  let title = dict["title"] as? String,
                  let hour = (dict["hour"] as? NSNumber)?.intValue,
                  let minute = (dict["minute"] as? NSNumber)?.intValue else {
                return
            }
            let bodyText = (dict["body"] as? String) ?? ""
            let repeats = (dict["repeats"] as? NSNumber)?.boolValue ?? false

            center.requestAuthorization(options: [.alert, .sound, .badge]) { [weak webView] granted, _ in
                guard granted else {
                    self.dispatchEvent(["type": "scheduled", "id": id, "ok": false, "reason": "denied"], webView: webView)
                    return
                }
                center.removePendingNotificationRequests(withIdentifiers: [id])

                let content = UNMutableNotificationContent()
                content.title = title
                content.body = bodyText
                content.sound = .default

                let trigger: UNCalendarNotificationTrigger
                if repeats {
                    var dc = DateComponents()
                    dc.hour = max(0, min(23, hour))
                    dc.minute = max(0, min(59, minute))
                    trigger = UNCalendarNotificationTrigger(dateMatching: dc, repeats: true)
                } else {
                    let cal = Calendar.current
                    let now = Date()
                    var dc = cal.dateComponents([.year, .month, .day], from: now)
                    dc.hour = max(0, min(23, hour))
                    dc.minute = max(0, min(59, minute))
                    dc.second = 0
                    if let fireDate = cal.date(from: dc), fireDate <= now,
                       let tomorrow = cal.date(byAdding: .day, value: 1, to: fireDate) {
                        dc = cal.dateComponents([.year, .month, .day, .hour, .minute, .second], from: tomorrow)
                    }
                    trigger = UNCalendarNotificationTrigger(dateMatching: dc, repeats: false)
                }

                let req = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
                center.add(req) { [weak webView] err in
                    self.dispatchEvent([
                        "type": "scheduled",
                        "id": id,
                        "ok": err == nil,
                        "reason": err?.localizedDescription ?? ""
                    ], webView: webView)
                }
            }

        case "scheduleWeekly":
            guard let id = dict["id"] as? String, !id.isEmpty,
                  let title = dict["title"] as? String,
                  let weekday = (dict["weekday"] as? NSNumber)?.intValue,
                  let hour = (dict["hour"] as? NSNumber)?.intValue,
                  let minute = (dict["minute"] as? NSNumber)?.intValue else {
                return
            }
            let bodyText = (dict["body"] as? String) ?? ""

            center.requestAuthorization(options: [.alert, .sound, .badge]) { [weak webView] granted, _ in
                guard granted else {
                    self.dispatchEvent(["type": "scheduled", "id": id, "ok": false, "reason": "denied"], webView: webView)
                    return
                }
                center.removePendingNotificationRequests(withIdentifiers: [id])

                let content = UNMutableNotificationContent()
                content.title = title
                content.body = bodyText
                content.sound = .default

                var dc = DateComponents()
                dc.weekday = max(1, min(7, weekday))
                dc.hour = max(0, min(23, hour))
                dc.minute = max(0, min(59, minute))

                let trigger = UNCalendarNotificationTrigger(dateMatching: dc, repeats: true)
                let req = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
                center.add(req) { [weak webView] err in
                    self.dispatchEvent([
                        "type": "scheduled",
                        "id": id,
                        "ok": err == nil,
                        "reason": err?.localizedDescription ?? ""
                    ], webView: webView)
                }
            }

        default:
            break
        }
    }

    private func dispatchEvent(_ payload: [String: Any], webView: WKWebView?) {
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8) else {
            return
        }
        DispatchQueue.main.async {
            webView?.evaluateJavaScript(
                "window.dispatchEvent(new CustomEvent('notificationEvent', { detail: \(json) }))"
            )
        }
    }
}
