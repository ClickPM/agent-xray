# 自托管字体(R-V2)

- `Geist-Variable.woff2` — Geist Sans **变量字体**(weight 100–900),69.5 KB
- `GeistMono-Variable.woff2` — Geist Mono **变量字体**(weight 100–900),71.2 KB

取自 `geist@1.9.2` npm 包(`dist/fonts/geist-sans/Geist-Variable.woff2` 与 `dist/fonts/geist-mono/GeistMono-Variable.woff2`),不写入 `package.json` 依赖。

## 为什么自托管

`next/font/local` 在构建期把 woff2 编进同源静态资源,首访零外域字体请求,断外网也保证字体一致(延续 R9 自托管方案)。

## 为什么使用变量字体

v2 设计系统用到 400 / 500 / 600 等多档字重,单份变量字体即可覆盖全部字重且总体体积小于多份静态字重文件。

## 升级

```bash
npm pack geist
tar -xzf geist-*.tgz
# 从 package/dist/fonts/ 复制 Geist-Variable.woff2、GeistMono-Variable.woff2 与 package/LICENSE.txt
```

`OFL.txt` 是 SIL Open Font License 1.1 原文(随 `geist` 包分发),随字体分发是许可要求,不要删。
