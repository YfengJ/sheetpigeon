# 收表鸽 · SheetPigeon

**一张 Excel 总表分给各组填，收回来按编号核对。**

[打开网页版](https://yfengj.github.io/sheetpigeon/#zh) · [直接处理一处冲突](https://yfengj.github.io/sheetpigeon/#demo-zh) · [下载单文件离线版](https://github.com/YfengJ/sheetpigeon/releases/latest/download/sheetpigeon.html) · [English](README.md)

北岸店的帆布袋，总表记了 **24** 个。初盘表填 **21**，复盘表改成 **23**。另一家店顺手把行列重新排过，还有一家少交了一行。

收表鸽会把同一格的几种答案放在一起，标出文件名和单元格。你决定写回哪个数，再下载合并副本、核对记录和需要补收的表。浏览器在本机处理文件，无需注册。

[![从三家门店的盘点回表中找出冲突、补收缺失行并核对导出文件](docs/demo-zh.gif)](https://yfengj.github.io/sheetpigeon/#demo-zh)

[查看静态截图](docs/review-zh.png) · [下载中文样例 ZIP](https://github.com/YfengJ/sheetpigeon/releases/latest/download/SheetPigeon-zh.zip) · [复现整个流程](examples/README.md)

## 一分钟试用

1. 打开[盘点样例](https://yfengj.github.io/sheetpigeon/#demo-zh)，在货号 `00101` 的两份回表中选择复盘值 **23**。
2. 在「改动」中搜索 `00104`，核对实盘数 **0** 和备注「待到货」。切到「待收」，可以只给漏交的那一行生成补收表。
3. 点「导出结果」，下载总表和核对记录。用能重算公式的表格软件打开合并副本，「汇总」页应显示**已盘 11 行，实盘 283 件，待盘 1 行**。

样例用的是真实格式的 Excel 文件，数据均为虚构。你也可以[下载样例](examples/)，从分发表开始试。

## 换成自己的表

| 环节 | 做法 |
| --- | --- |
| 设置 | 打开未改动的 `.xlsx` 总表，确认工作表、表头和数据末行。选货号、工号等稳定编号。若同一货号在不同门店重复，把门店和货号都设为编号。 |
| 分组 | 按门店、部门或班级拆分。选好允许对方看到的参照列和能填写的列。每份新表只包含该组的行和选中的字段。 |
| 分发 | 保存私有项目。解压分发表 ZIP，**每组只发对应的一份 Excel**。请对方填写黄色列，保留表头、编号和回表标识。 |
| 收表 | 重新打开 `.pigeon` 项目，把收到的 Excel、CSV 或 ZIP 一起拖进来。可查每组收了多少、缺哪些编号和必填项。 |
| 核对 | 不同回表对同一格给出不同新值时，由你选择。只有一个新值时默认采用，可在「改动」逐条改回原值。核查异常后导出。 |

**之前已经把表发出去了？** 打开当时的原表，选择「普通副本」，设置编号和填报列。请只处理你信任的回表。没有回表标识时，无法验证所属批次。

[试试两园区设备归还样例](examples/copies.md#中文步骤) · [下载中文文件](https://github.com/YfengJ/sheetpigeon/releases/latest/download/SheetPigeon-copies-zh.zip)　北园交 Excel，南园交 CSV。两个园区的资产号都从 `001` 开始，补交一格日期后检查四行结果。

**每周都要收？** 在「收表」页导出配置。下周打开新总表，确认工作表与行范围，再在「列的用途」载入配置。工具按列名复用规则，分发前请重新核对范围。

## 它怎么决定写回什么

| 收到的内容 | 处理方式 |
| --- | --- |
| 空白 | 保留原值。其他回表仍可以更新这一格。 |
| 数字 0 | 作为有效答案处理。 |
| 多人填了相同的新值 | 合成一个选项，保留每一份来源。 |
| 两个不同的新值 | 需要你选择，也可以保留总表原值。上传顺序不决定结果。 |
| 同一文件内编号重复 | 该文件里这个编号的所有行都跳过，列入异常。 |
| 编号不存在、标识对不上、参照值被修改 | 跳过整行。带标识的分发表还要求保留参照列。 |
| 填报格含公式、错误值或类型不符 | 跳过这个单元格，提示核查。 |
| 整行没交或缺必填项 | 放入「待收」。补收表只包含这些记录，沿用原表初始值。 |

核对记录分为改动明细、跳过记录、待收清单和来源文件。改动明细能查到总表位置、原值、各份填报值、最终选择和来源单元格。

## 离线与隐私

下载 [`sheetpigeon.html`](https://github.com/YfengJ/sheetpigeon/releases/latest/download/sheetpigeon.html)，在电脑上用新版浏览器直接打开。页面包含所需代码、字体和后台处理程序。文件只在当前会话中处理，离开前请保存项目。

- **`.pigeon` 项目未加密**，包含原表、回表和核对选择，请仅自己保留。全部分发表的 ZIP、核对记录也不适合发给单个填报人。
- 回表标识能帮你发现错行、错批，无法证明发件人身份。请保留未修改的总表，手动确认每份文件的收件人。
- 只打开可信的总表。合并副本会保留原工作簿已有的链接和其他内容。导出后用表格软件重算公式，核对汇总和透视表。
- 工号、货号等带前导零的编号建议从一开始就存成文本。`00101` 和 `101` 是两个不同的编号。整行排序可以匹配，单独打乱一列会破坏数据之间的关系。

## 命令行

下载 [`sheetpigeon.mjs`](https://github.com/YfengJ/sheetpigeon/releases/latest/download/sheetpigeon.mjs)，有 Node.js 22.13 或更新版本即可运行，不需要另装依赖。

```sh
node sheetpigeon.mjs example --lang zh --out demo
node sheetpigeon.mjs merge demo/collection.pigeon demo/replies --lang zh --out review
```

样例故意留了一处冲突，第二条命令会以状态码 **2** 结束。用网页打开 `review/review.pigeon` 处理，或者查看 `review/review.json`，把 `review/picks.json` 中唯一的 `null` 改成 `2`，选择复盘值 23 后执行下面的命令。

```sh
node sheetpigeon.mjs merge review/review.pigeon --picks review/picks.json --lang zh --out final
```

[命令行与配置文件说明](docs/cli.md) · [从源码构建和测试](CONTRIBUTING.md)

## 使用范围

一次处理一张规整的数据表。总表支持无密码、无签名的 `.xlsx`。每个工作簿最大 **32 MiB**，回表合计 **96 MiB**，最多 **200 个分组、200 份回表、5 万个可见数据行**。另有解压体积、单元格数量及核对记录限制。大批量处理建议使用电脑。

目前只更新已有记录，不自动新增、删除或清空。宏文件、受保护的总表工作表、包含公式或合并单元格的列不能用作填报列。旧版 `.xls` 请先另存为 `.xlsx`。

[详细规则与限制](docs/behavior.md) · [可复现的规模测试](docs/verification.md) · [反馈问题，请仅提供虚构样例](https://github.com/YfengJ/sheetpigeon/issues/new)

按 [MIT 许可证](LICENSE) 开源，两个单文件版本均内置第三方许可声明。
