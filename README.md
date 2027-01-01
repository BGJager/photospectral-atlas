# 光合星图 v0.8.6　公开体验

从邻星回望太阳，比较行星轨道上的光量，再用具名叶片的测量曲线估算能吸收多少光子。

[GitHub Pages 入口](https://bgjager.github.io/photospectral-atlas/) · [GPT 正式站](https://photospectral-atlas-10pc.bghuizhong007.chatgpt.site/) · [图文公告](https://bgjager.github.io/photospectral-atlas/whats-new.html) · [更新记录](./CHANGELOG.md) · [离线下载](https://github.com/BGJager/photospectral-atlas/releases/latest)

## 第一次打开

1. 点页首版本号，在「从这里看太阳」中选择「从蒂加登星回望太阳」。金色指针提示太阳的方向，点「太阳」重新对准。星点取自目录，光度大小仅供辨认。我们仍在看以太阳为中心的约 10 pc 样本，视线覆盖长度会随观察点和方向变化。
2. 在「近邻星空 → 星表」中搜索 GJ 725、GJ 876 c 或 HD 219134。可先看多星系统关系，也可直达行星。随机旅行按系统抽选，支持返回上一站。
3. 打开「研究」。在「光谱与轨道」看水带和光量，在「生物光谱」查看单叶测量，在「光子收支」用玉米 CORN1 试试地球与比邻星 b 的跨系统对比。也可只在「恒星光谱」「光谱对比」中查看光源。

## 哪些数字可以比较

- 10 pc 主表含 336 个系统，默认显示其中 264 个。太阳和 TRAPPIST-1 分别作为基准与区外参照。另有 18 个候选系统。共 62 个系统、65 个恒星分量可进入轨道场景，有 132 条行星轨道。16 条新增轨道因偏心率缺失或仅有上限，以虚线圆轨道示意。天体姿态、外观、照明与演示相位均不能用于实测位置预测。
- 传统液态水参考带默认使用 ExoColumn v1.1.0，保留 K14 作为历史对照。按一个地球质量计算，未模拟真实大气、云和自转。带内时间只考虑固定轨道几何。光量示意带中的目标值属于教学假设。
- 太阳、比邻星、TRAPPIST-1、巴纳德星、GJ 411 和波江座 ε 有绝对参考谱。原有 24 条行星轨道可查分波段光子通量密度（PFD）。TRAPPIST-1 使用包含模型的自适应估算，GJ 411 缺完整长波窗。GJ 876 和 HD 219134 只列独立的 1 au 补充光量。新增 108 条轨道均未接入逐行星光量或叶片收支。
- 历史相容度 C 在 400–750 nm 的等总光子条件下比较谱形。3 颗星与 5 条整细胞吸收权重的 15 个比值保持原口径。部分曲线来自论文图线数字化，缺少作者完整逐点表，C 可以超过 1。不能根据它预测吸收率、光合效率或生长。
- 57 片叶按样品和波段分别审核。仅在同叶、同面和可比几何等条件满足时估算表观吸收率。光子收支采用无大气衰减、垂直照射、叶片光学性质固定的假设。空值表示资料或质量条件不足。

## 离线体验与源码

普通使用请从 [v0.8.6 Release](https://github.com/BGJager/photospectral-atlas/releases/tag/v0.8.6) 下载带版本号的离线 ZIP，全部解压后打开 `index.html`。请保留同级文件和 `art` 子目录。星图、光谱与 CSV 导出无需服务器或账户。外部论文链接需要联网。

源码沿用 v0.7.3 的素材管理方式，Git 自动生成的源码包不含六张可复建的 TRAPPIST-1 c–h 程序纹理。首次从源码运行时，在仓库根目录用已有 Python 环境生成这些纹理。脚本的依赖与版本见 [render_maps.py](tools/render_maps.py)。其余已发布的程序图像和素材来源记录保留在仓库中。

```sh
python tools/render_maps.py trappist1-c trappist1-d trappist1-e trappist1-f trappist1-g trappist1-h
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

打开 [本机预览](http://127.0.0.1:8000/)。`dist/` 是静态站目录，部署时须包含已生成的纹理。使用 Node.js 20 或更高版本，将 `node tools/build_offline.mjs offline` 的输出写到新的 `offline/` 目录，可直接从本机打开。执行 `node --test tests/*.test.cjs` 可复查核心计算与导航。浏览器回归需要本机已有 Playwright 和 Chrome 或 Edge，例如 `node tests/voyage-flow.cjs offline/index.html checks-v086`，检查输出目录必须是新目录。

## GitHub Pages 发布

Pages 仅发布本仓库最新的正式 GitHub Release。日常提交、单独推标签、草稿和预发布都不更新站点。Pages 的发布与 GPT 站点相互独立。

1. 在包含本工作流的提交上创建形如 `v0.8.7` 的标签。确认 `dist/index.html` 的版本号一致，保留 `credits.html`、`whats-new.html` 和模型署名。
2. 先把 `photospectral-atlas-v0.8.7-offline.zip` 附在草稿上，再发布为最新正式版。工作流读取该标签的 `dist/`，校验附件摘要，仅提取所缺的六张 TRAPPIST-1 贴图。若未附 ZIP 且贴图生成器仍与 v0.8.6 一致，允许复用已校验的六张原图。若生成器有改动，请提供与版本匹配的附件。
3. 在 Actions 的 **Publish stable Atlas to Pages** 查看结果。若发布工具未触发事件，或需要重试，用 **Run workflow** 选择 `main`，它只会重新构建当前最新正式版。发布失败时不会用未通过检查的文件覆盖上一个站点。

## 来源和使用范围

此站用于非商业科学交流与教育。发布包包含运行所需的事实字段、经处理的展示数据、派生计算与图像，保留各来源单独的权利和条件。特别注意 ESA/Gaia 数据的非商业使用条件。请阅读[数据、署名与使用说明](https://photospectral-atlas-10pc.bghuizhong007.chatgpt.site/credits.html)或[仓库内的说明文件](dist/credits.html)。关于材料重用，请以每个原始来源的条款为准。网站不代表相关机构的立场。

[太阳系模型和贴图出处](tools/sources.json) · [ExoColumn MIT 声明](dist/ExoColumn-LICENSE.txt) · [v0.7.3 原技术说明](https://github.com/BGJager/photospectral-atlas/blob/51316f25391980be97f602b74e34a96d80730025e5876bec44dad2343a3ec997/README.md)
