# 光合星图 · 10 pc Atlas

交互原型 v0.1。通过太阳、比邻星和 TRAPPIST-1 三条模型光谱，探索 400–750 nm 内的光子如何分布。TRAPPIST-1 是 10 pc 样本外的对照。恒星目录另含半人马座 α A/B、巴纳德星、GJ 411 和波江座 ε 的文献参数。

## 运行

解压后用现代浏览器打开 `index.html`，保留同级脚本、样式和 `art/` 目录。托管源码中的站点目录为 `dist/`，离线发行包将该目录平铺在根目录。浏览和导出均在本地运行。无需安装依赖，外部文献链接需要网络。

- 在“恒星探索”切换目标。点星体可以放大或复位。选择四格按钮打开完整目录。
- 在“光谱对比”切换图例，保留任意一至三条曲线。单星视图的颜色用于标记波长，对比视图的颜色用于区分恒星。纵轴根据所选模型自动调整。
- 悬停或轻触查看每个 1 nm 分箱。键盘聚焦图表后按左右方向键移动，Shift 加方向键移动 10 nm，Home 和 End 移到两端，Esc 隐藏读数。
- “波段占比”汇总 400–500、500–600、600–700 和 700–750 nm。下载按钮按当前选择导出 UTF-8 CSV，数值为无量纲小数。

## 数据与可复核范围

| 对象 | 参考有效温度 | 模型温度 | log g（cgs） | FITS 列 | 参考来源 |
|---|---:|---:|---:|---|---|
| 太阳 | 5772 K（名义值） | 5800 K | 4.5 | g45 | [IAU 2015 B3](https://www.iau.org/static/resolutions/IAU2015_English.pdf#page=7) |
| 比邻星 | 2980 ± 80 K | 2900 K | 5.0 | g50 | [Ribas 等，2017，表 11](https://doi.org/10.1051/0004-6361/201730582) |
| TRAPPIST-1 | 2566 ± 26 K | 2600 K | 5.0 | g50 | [NASA Exoplanet Archive，Agol 等，2021](https://exoplanetarchive.ipac.caltech.edu/overview/TRAPPIST-1) |

三条曲线来自 STScI 分发的 PHOENIX / BT-Settl 合成光谱，采用模型 [M/H] = 0.0 dex。2600 K 对应 cool 源包，较高温度采用 hot 源包。跨源包比较可能含分发差异。v0.3 标识分箱数据的处理版本。每条记录均含源文件 URL、整文件 SHA-256 和重力列。[STScI 分发说明](https://www.stsci.edu/hst/instrumentation/reference-data-for-calibration-and-tools/astronomical-catalogs/phoenix-models-available-in-synphot)

`spectra.js` 只包含三组预先分箱的相对光子份额及其来源。原处理将波长 Å 除以 10 得 nm，取波长与 FLAM 的乘积，在原生点间做分段线性积分，包括各箱边界的部分区间。第 i 项为 [400+i, 401+i) nm 内的积分除以 400–750 nm 的积分，i = 0…349，末箱含右端点。波长无关的比例因子在分子、分母中消去。每颗星 350 项之和为 1。图中连线仅供读数。远红光占比以完整展示窗口为分母，不能直接推断绝对辐照、光合作用效率或行星宜居性。

`app.js` 管理恒星资料、出处和交互。`chart.js` 根据已分箱数据绘图、汇总和导出。`sky.js` 和 `art/` 提供程序化星空及原创恒星插图。图片为视觉示意，颜色、相对大小、表面纹理和背景位置不具有观测含义。可选的 `tools/render.py` 在脚本目录生成同名 WebP，使用的依赖及版本见文件头。运行网页只需随包图像。

目录中的近邻分量采用视差倒数换算距离。光谱型、温度与模型来源可在界面中逐项展开。[Reylé 等，2021](https://vizier.cds.unistra.fr/viz-bin/VizieR?-source=J/A+A/650/A201)
