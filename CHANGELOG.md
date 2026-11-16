# Changelog

All notable changes to this project will be documented in this file. See [commit-and-tag-version](https://github.com/absolute-version/commit-and-tag-version) for commit guidelines.

## [0.4.0](https://github.com/SightlessDog/clipdrill/compare/v0.3.0...v0.4.0) (2026-11-16)

### Features

* **billing:** sell plans with Stripe Checkout, plan stored on the server ([cc1600b](https://github.com/SightlessDog/clipdrill/commit/cc1600b28eb38983ca92c87d35d15ad238a3f390))

## [0.3.0](https://github.com/SightlessDog/clipdrill/compare/v0.2.0...v0.3.0) (2026-11-16)

### Features

* **certificate:** remove LinkedIn from the certificate and the offer ([a01c635](https://github.com/SightlessDog/clipdrill/commit/a01c6351a8ffb3020d4d5daef3d1532c8da70e08))
* **course:** add speed run for finished lessons ([800bfa3](https://github.com/SightlessDog/clipdrill/commit/800bfa397337676ea6034eef8c60d4a943275dc2))
* **course:** put the lessons in teaching order ([f3fde93](https://github.com/SightlessDog/clipdrill/commit/f3fde93cc714ca6d42d0e899341d731b97ecd347))
* **daw:** add Arrangement View with recording, playback and editing ([8444f2b](https://github.com/SightlessDog/clipdrill/commit/8444f2b095a3696b00f7a0aed1882add48e7d2a7))
* **daw:** add automation in the Arrangement, with two lessons ([80108a1](https://github.com/SightlessDog/clipdrill/commit/80108a1b3bef94f9528675814780ac3124a67521))
* **daw:** add EQ Eight and Delay, each with a lesson ([5c18067](https://github.com/SightlessDog/clipdrill/commit/5c18067f95f3868cdb10e78e4b7a433b1de747a8))
* **daw:** add sidechain to the Compressor, with a lesson ([c3ef8c9](https://github.com/SightlessDog/clipdrill/commit/c3ef8c9df202931457cdaca0439a818207801e23))
* **daw:** add tracks up to 8, with instruments in the Browser ([4a6f242](https://github.com/SightlessDog/clipdrill/commit/4a6f242072e4989db80ca365c1368d7450bb0c57))
* **daw:** change note length, with a lesson ([65f426f](https://github.com/SightlessDog/clipdrill/commit/65f426fdc8966cfd3dd5cd99b07303cce0a15444))
* **daw:** export the song as a WAV file, with a lesson ([675d640](https://github.com/SightlessDog/clipdrill/commit/675d640f779bcc88618e10ee2e086483aa4e1f04))
* **daw:** give the simulator its own visual design ([0f43dbf](https://github.com/SightlessDog/clipdrill/commit/0f43dbfb20414325e03f64b22caa4d264a79e0f6))
* **demo:** add a target-song preview at #/demo ([bcb3904](https://github.com/SightlessDog/clipdrill/commit/bcb3904c970ec603bd045ad51665c9c8134d6603))
* **studio:** add the Studio, a free simulator with saved sets ([ff68ef2](https://github.com/SightlessDog/clipdrill/commit/ff68ef20d049949c26e53e65866352f50f9e0ee7))

### Fixes

* **certificate:** rename to Clipdrill Music Production Fundamentals ([3e3268e](https://github.com/SightlessDog/clipdrill/commit/3e3268e9d26cb1431eb80fb822786fd28e116f5c))
* **daw:** name the output track Main, as Live 12 does ([325c2fd](https://github.com/SightlessDog/clipdrill/commit/325c2fd5c377fcb690d7a3d0f2eaf9e2c06f5e87))

## [0.2.0](https://github.com/SightlessDog/clipdrill/compare/v0.1.0...v0.2.0) (2026-11-16)

### Features

* **classroom:** add class relay server ([b092d9c](https://github.com/SightlessDog/clipdrill/commit/b092d9c16ddab8ca10b9a3a318e002bb7fa92e63))
* **classroom:** add teacher dashboard, live watch, take control and presenting ([6a6a03d](https://github.com/SightlessDog/clipdrill/commit/6a6a03d520bee3ab0885f805d0828da51af2dfe1))
* **classroom:** merge classroom mode and lesson help ([b86c6ec](https://github.com/SightlessDog/clipdrill/commit/b86c6ec0b3d7ca6b777cadd78638d451963d4286))
* **classroom:** run the classroom on Firebase Auth and Realtime Database ([8366c46](https://github.com/SightlessDog/clipdrill/commit/8366c464d34d2a80592b40d47fd5296936ead239))
* **daw:** sanitize simulator state and actions from other browsers ([4f6a169](https://github.com/SightlessDog/clipdrill/commit/4f6a169f346d6bc208248c38ad9fb80a6dea748e))
* **lessons:** show the solution, follow moved clips, drag clips between slots ([af1448a](https://github.com/SightlessDog/clipdrill/commit/af1448a3dbf984b7d222e0579d7d07250d655e7a))

### Fixes

* **classroom:** bound database writes, delete stale accounts, harden hosting ([ef867ff](https://github.com/SightlessDog/clipdrill/commit/ef867ff9317bc56face4b23abf93942fa5128550))
* **classroom:** honest privacy text, account deletion, reliable live view ([5ea6d60](https://github.com/SightlessDog/clipdrill/commit/5ea6d609f0eaf9925c681418f77f57c8f494e19b))

## 0.1.0 (2026-11-13)

### Features

* **app:** add simulator UI, lesson player and site pages 9ea33d5
* **course:** add 27 lessons in 9 modules de19e5a
* **daw:** add simulator state model and Web Audio engine 8391450
* **i18n:** add Spanish and German for course and site 358a386
* **voice:** add pre-generated voice-over in three languages 35e4fdb
