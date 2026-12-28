cmake_minimum_required(VERSION 3.22.1)
project(krona_audio LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# Oboe arrives through Gradle (prefab), so no C++ source of it lives in this repo.
find_package(oboe REQUIRED CONFIG)

add_library(krona_audio SHARED krona_jni.cpp krona_take.cpp)
# -O2 on purpose in every build type: the test APK is a debug build and audio must stay fast there too.
# No -ffast-math: the effects rely on exact handling of invalid samples and must match the Java fallback.
target_compile_options(krona_audio PRIVATE -O2 -Wall -Wextra)
# 16 KB memory pages: required by Google Play for new Android versions.
target_link_options(krona_audio PRIVATE "-Wl,-z,max-page-size=16384")
target_link_libraries(krona_audio PRIVATE oboe::oboe log)
