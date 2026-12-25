---
"react-use-echarts": patch
---

Maintenance release, built with the native React Compiler (Oxc) and the updated toolchain. No API, type or runtime behavior change: the JavaScript differs from 4.0.5 only in three `"use no memo"` directives, which mark hooks the compiler already left alone, and in the name of one local variable. The type declarations are identical.
