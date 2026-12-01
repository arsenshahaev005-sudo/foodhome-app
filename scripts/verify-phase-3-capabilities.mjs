import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");
const requireText = (content, expected, file) => {
  assert.ok(content.includes(expected), `${file} must contain ${expected}`);
};
const forbidText = (content, forbidden, file) => {
  assert.ok(!content.includes(forbidden), `${file} must not contain ${forbidden}`);
};

const manifest = JSON.parse(read("bridge-contract/manifest.json"));
assert.equal(manifest.contractVersion, "1.14.0");
assert.equal(manifest.bridgeMajor, 1);
assert.deepEqual(manifest.phase0Capabilities, []);
assert.deepEqual(manifest.compiledCapabilities, [
  "getNotificationStatus",
  "requestLocation",
  "requestNotificationPermission",
  "share",
]);
for (const forbidden of ["openPayment", "openAuth", "executeNativeMethod", "eval"]) {
  assert.equal(manifest.compiledCapabilities.includes(forbidden), false);
}

const androidManifestPath = "android/app/src/main/AndroidManifest.xml";
const androidManifest = read(androidManifestPath);
for (const permission of [
  "android.permission.ACCESS_COARSE_LOCATION",
  "android.permission.ACCESS_FINE_LOCATION",
  "android.permission.POST_NOTIFICATIONS",
]) {
  requireText(androidManifest, permission, androidManifestPath);
}
forbidText(androidManifest, "android.permission.CAMERA", androidManifestPath);
requireText(androidManifest, "androidx.core.content.FileProvider", androidManifestPath);
requireText(androidManifest, 'android:exported="false"', androidManifestPath);
requireText(androidManifest, '${applicationId}.fileprovider', androidManifestPath);
assert.equal(execFileSync("git", ["ls-files", "--", "**/google-services.json"], { cwd: root, encoding: "utf8" }).trim(), "");
requireText(androidManifest, 'android:name="firebase_messaging_auto_init_enabled" android:value="false"', androidManifestPath);

const androidWebViewPath =
  "android/app/src/main/java/market/foodhome/app/web/FoodHomeWebView.kt";
const androidWebView = read(androidWebViewPath);
requireText(androidWebView, "BridgeRequestValidator(manifest, environment.trustedOrigin)", androidWebViewPath);
requireText(androidWebView, "dispatcher.dispatch(result.request)", androidWebViewPath);
requireText(androidWebView, "fileChooserParams.isCaptureEnabled", androidWebViewPath);
forbidText(androidWebView, "addJavascriptInterface", androidWebViewPath);

const androidShellPath =
  "android/app/src/main/java/market/foodhome/app/ui/FoodHomeAppShell.kt";
const androidShell = read(androidShellPath);
requireText(androidShell, "ActivityResultContracts.PickVisualMedia", androidShellPath);
requireText(androidShell, "ActivityResultContracts.TakePicture", androidShellPath);
requireText(androidShell, "FileProvider.getUriForFile", androidShellPath);
requireText(androidShell, "showLocationConfirmation = true", androidShellPath);
// Android 0.2.3 replaces the extra pre-prompt with a one-shot OS permission flow.
forbidText(androidShell, "showNotificationConfirmation", androidShellPath);
requireText(androidShell, "permissionFlow.request(completion)", androidShellPath);
requireText(androidShell, "ActivityResultContracts.RequestPermission()", androidShellPath);
requireText(androidShell, "Lifecycle.State.RESUMED", androidShellPath);
forbidText(androidShell, "Base64", androidShellPath);

const androidLocationPath =
  "android/app/src/main/java/market/foodhome/app/location/AndroidLocationProvider.kt";
const androidLocation = read(androidLocationPath);
requireText(androidLocation, "requestCurrentLocation", androidLocationPath);
requireText(androidLocation, "LocationManagerCompat.getCurrentLocation", androidLocationPath);
requireText(androidLocation, "CurrentLocationRequest", androidLocationPath);
const currentLocationRequestPath =
  "android/app/src/main/java/market/foodhome/app/location/CurrentLocationRequest.kt";
const currentLocationRequest = read(currentLocationRequestPath);
requireText(currentLocationRequest, '"TIMEOUT"', currentLocationRequestPath);
requireText(currentLocationRequest, "cleanup()", currentLocationRequestPath);
forbidText(androidLocation, "requestLocationUpdates", androidLocationPath);

const androidPushPath =
  "android/app/src/main/java/market/foodhome/app/notifications/PushLifecyclePolicy.kt";
const androidPush = read(androidPushPath);
requireText(androidPush, "SensitivePushToken(<redacted>", androidPushPath);
requireText(androidPush, "DisabledPushTokenSink", androidPushPath);
forbidText(androidPush, "FirebaseMessagingService", androidPushPath);

requireText(androidShell, "stringResource(R.string.share_chooser_title)", androidShellPath);
requireText(
  androidShell,
  "remember(manifest, environment.trustedOrigin, shareChooserTitle, permissionFlow)",
  androidShellPath,
);
forbidText(androidShell, "context.getString(R.string.", androidShellPath);

const iosProjectPath = "ios/FoodHomeApp.xcodeproj/project.pbxproj";
const iosProject = read(iosProjectPath);
requireText(iosProject, "INFOPLIST_KEY_NSCameraUsageDescription", iosProjectPath);
requireText(iosProject, "INFOPLIST_KEY_NSLocationWhenInUseUsageDescription", iosProjectPath);
requireText(iosProject, 'CODE_SIGN_ENTITLEMENTS = "$(FOODHOME_APP_ENTITLEMENTS)"', iosProjectPath);
requireText(iosProject, "FOODHOME_APP_ENTITLEMENTS = FoodHomeApp/FoodHomeApp.entitlements", iosProjectPath);
requireText(read("ios/Config/Staging.xcconfig"), "FOODHOME_APP_ENTITLEMENTS = FoodHomeApp/FoodHomeStaging.entitlements", "Staging.xcconfig");
requireText(read("ios/FoodHomeApp/FoodHomeStaging.entitlements"), "webcredentials:staging.foodhome.market", "FoodHomeStaging.entitlements");
const entitlements = read("ios/FoodHomeApp/FoodHomeApp.entitlements");
requireText(entitlements, "<key>aps-environment</key>", "FoodHomeApp.entitlements");
requireText(read("ios/FoodHomeApp/Info.plist"), "<key>FoodHomeAPSEnvironment</key>", "Info.plist");
requireText(iosProject, "FOODHOME_APS_ENVIRONMENT = development", iosProjectPath);
requireText(iosProject, "FOODHOME_APS_ENVIRONMENT = production", iosProjectPath);
requireText(entitlements, "$(FOODHOME_APS_ENVIRONMENT)", "FoodHomeApp.entitlements");
requireText(read("ios/FoodHomeApp/Info.plist"), "$(FOODHOME_APS_ENVIRONMENT)", "Info.plist");
requireText(entitlements, "<key>com.apple.developer.associated-domains</key>", "FoodHomeApp.entitlements");
requireText(entitlements, "webcredentials:foodhome.market", "FoodHomeApp.entitlements");
forbidText(entitlements, "applinks:", "FoodHomeApp.entitlements");
forbidText(entitlements, "webcredentials:staging.foodhome.market", "FoodHomeApp.entitlements");
forbidText(iosProject, "com.apple.developer.associated-domains", iosProjectPath);

for (const file of [
  "IOSCapabilityCoordinator.swift",
  "IOSLocationProvider.swift",
  "IOSNotificationCoordinator.swift",
  "FoodHomeAppDelegate.swift",
  "TemporaryMediaStore.swift",
  "IOSMediaPickerCoordinator.swift",
]) {
  const references = iosProject.match(new RegExp(file.replace(".", "\\."), "g")) ?? [];
  assert.ok(references.length >= 3, `${file} must be referenced by the Xcode project`);
}

const iosWebViewPath = "ios/FoodHomeApp/WebView/WebViewStore.swift";
const iosWebView = read(iosWebViewPath);
requireText(iosWebView, "runOpenPanelWith parameters", iosWebViewPath);
assert.match(
  iosWebView,
  /@available\(iOS 18\.4, \*\)\s+func webView\(\s+_ webView: WKWebView,\s+runOpenPanelWith parameters: WKOpenPanelParameters,/,
  "iOS file-picker delegate must be availability-gated without raising the app deployment target",
);
assert.match(
  iosWebView,
  /deinit\s*\{[\s\S]*?MainActor\.assumeIsolated\s*\{[\s\S]*?removeMessageHandler\(from: webView\)/,
  "WebView message-handler teardown must explicitly preserve main-actor isolation",
);
requireText(iosWebView, "frame.isMainFrame", iosWebViewPath);
requireText(iosWebView, "mediaPickerCoordinator.present", iosWebViewPath);

const iosLocationPath = "ios/FoodHomeApp/Location/IOSLocationProvider.swift";
const iosLocation = read(iosLocationPath);
requireText(
  iosLocation,
  "@preconcurrency CLLocationManagerDelegate",
  iosLocationPath,
);

const iosCapabilityPath =
  "ios/FoodHomeApp/Capabilities/IOSCapabilityCoordinator.swift";
const iosCapability = read(iosCapabilityPath);
requireText(iosCapability, "UIActivityViewController", iosCapabilityPath);
requireText(iosCapability, "locationProvider.requestCurrentLocation", iosCapabilityPath);
requireText(iosCapability, "notificationCoordinator.requestAuthorization", iosCapabilityPath);
requireText(iosCapability, "manifest.advertisedCapabilities", iosCapabilityPath);

const iosBridgeManifestPath = "ios/FoodHomeApp/Bridge/BridgeManifest.swift";
const iosBridgeManifest = read(iosBridgeManifestPath);
requireText(
  iosBridgeManifest,
  "encoder.outputFormatting = [.withoutEscapingSlashes]",
  iosBridgeManifestPath,
);

const iosPushPath = "ios/FoodHomeApp/Notifications/FoodHomeAppDelegate.swift";
const iosPush = read(iosPushPath);
requireText(iosPush, "didRegisterForRemoteNotificationsWithDeviceToken", iosPushPath);
requireText(iosPush, "IOSPushRegistration.shared.receive", iosPushPath);
forbidText(iosPush, "DisabledPushTokenSink", iosPushPath);
requireText(iosPush, "foodHomePushRoute", iosPushPath);
forbidText(iosPush, "print(", iosPushPath);

const iosMediaPath = "ios/FoodHomeApp/Media/IOSMediaPickerCoordinator.swift";
const iosMedia = read(iosMediaPath);
requireText(iosMedia, "PHPickerViewController", iosMediaPath);
requireText(iosMedia, "UIImagePickerController", iosMediaPath);
forbidText(iosMedia, "base64", iosMediaPath);

for (const forbiddenRoot of ["frontend", "backend", "server"]) {
  assert.equal(
    existsSync(resolve(root, forbiddenRoot)),
    false,
    `Phase 3 must not create a root ${forbiddenRoot}/ implementation`,
  );
}

const dependenciesPath = "docs/integration/food-home-required-changes.md";
const dependencies = read(dependenciesPath);
for (const task of [
  "FH-WEB-001",
  "FH-LINK-001",
  "FH-MEDIA-001",
  "FH-LOCATION-001",
  "FH-PUSH-001",
  "FH-PUSH-002",
  "FH-COMPAT-001",
]) {
  requireText(dependencies, task, dependenciesPath);
}

const repositoryText = [
  read(androidManifestPath),
  read(androidWebViewPath),
  read(androidShellPath),
  read(iosProjectPath),
  read(iosWebViewPath),
  read(iosCapabilityPath),
  read(iosPushPath),
].join("\n");
for (const forbidden of [
  "BEGIN PRIVATE KEY",
  "google-services.json\"",
  "FirebaseApp.configure()",
  "addJavascriptInterface",
]) {
  forbidText(repositoryText, forbidden, "Phase 3 implementation surface");
}

console.log("Phase 3 native capability invariants verified.");
