// Run by the APK workflow: teaches the generated Android project to build native/android/cpp
// (CMake) and to bring Oboe in. Throws when the build file is not the shape it expects, so the
// workflow falls back to the Java engine instead of producing a half-configured project.
const fs = require("fs");

const OBOE = "1.11.2";

function patchGradle(gradle) {
  if (gradle.includes("externalNativeBuild")) return gradle;
  if (!/^android\s*\{/m.test(gradle) || !/^\s*defaultConfig\s*\{/m.test(gradle) || !/^dependencies\s*\{/m.test(gradle)) {
    throw new Error("Android build file has an unexpected shape");
  }
  return gradle
    .replace(/^android\s*\{/m, [
      "android {",
      "    externalNativeBuild {",
      "        cmake {",
      '            path "src/main/cpp/CMakeLists.txt"',
      '            version "3.22.1"',
      "        }",
      "    }",
      "    buildFeatures {",
      "        prefab true",
      "    }",
    ].join("\n"))
    .replace(/^(\s*)defaultConfig\s*\{/m, (_, pad) => [
      `${pad}defaultConfig {`,
      `${pad}    externalNativeBuild {`,
      `${pad}        cmake {`,
      // Shared C++ runtime: required because Oboe ships as a shared library.
      // Flexible page sizes: 16 KB pages, required by Google Play on new Android versions.
      `${pad}            arguments "-DANDROID_STL=c++_shared", "-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON"`,
      `${pad}        }`,
      `${pad}    }`,
      `${pad}    ndk {`,
      `${pad}        abiFilters "arm64-v8a", "armeabi-v7a", "x86_64"`,
      `${pad}    }`,
    ].join("\n"))
    .replace(/^dependencies\s*\{/m, `dependencies {\n    implementation "com.google.oboe:oboe:${OBOE}"`);
}

module.exports = { patchGradle };

if (require.main === module) {
  const path = process.argv[2];
  if (!path) throw new Error("Usage: node patch-gradle.cjs <app/build.gradle>");
  fs.writeFileSync(path, patchGradle(fs.readFileSync(path, "utf8")));
}
