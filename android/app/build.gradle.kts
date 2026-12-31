import java.util.Properties

plugins {
    id("com.android.application")
    id("kotlin-android")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

val signingFile = rootProject.file("key.properties")
val upload = Properties()
if (signingFile.exists()) signingFile.inputStream().use { upload.load(it) }
val preview = providers.environmentVariable("IIUC_PREVIEW").orNull == "true"

android {
    namespace = "app.iiuccse.companion"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_11.toString()
    }

    defaultConfig {
        applicationId = "app.iiuccse.companion"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        if (signingFile.exists()) {
            create("upload") {
                storeFile = rootProject.file(upload.getProperty("storeFile"))
                storePassword = upload.getProperty("storePassword")
                keyAlias = upload.getProperty("keyAlias")
                keyPassword = upload.getProperty("keyPassword")
            }
        }
    }
    buildTypes {
        release {
            if (preview) {
                applicationIdSuffix = ".preview"
                signingConfig = signingConfigs.getByName("debug")
                isMinifyEnabled = false
                isShrinkResources = false
            } else if (signingFile.exists()) {
                signingConfig = signingConfigs.getByName("upload")
            }
        }
    }
}

flutter {
    source = "../.."
}
