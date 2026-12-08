# ClearWall

<p align="center">
  <img src="./src/assets/logo.png" width="96" alt="ClearWall Logo" />
</p>

一款**极简、原生**的 Windows 防火墙管理工具。直接通过 Rust + 微软官方 `INetFwPolicy2` COM 接口读写系统自带防火墙规则，不装底层驱动、不弹命令行黑框，用现代 Windows 11 Fluent UI 替代繁琐的 `wf.msc`。

- **介绍主页**：https://0use-TE.github.io/ClearWall/
- **下载安装包 & 便携单文件 (.exe)**：[GitHub Releases](https://github.com/0use-TE/ClearWall/releases/latest)

## 核心特性

- **完整原生规则管理**：直接读写 Windows 系统全部入站 / 出站规则，自动解析 `@FirewallAPI.dll,-xxxx` 资源名为可读中文。
- **友好实时搜索与过滤**：`Ctrl+F` 实时多关键词检索规则名、端口号、`.exe` 路径与分组，支持按方向、状态、动作和来源筛选。
- **快捷开放端口**：输入单端口（`8080`）、范围（`8000-8010`）或逗号分隔列表，一键创建 TCP / UDP / TCP+UDP 入站允许规则。
- **单个 `.exe` 规则管理**：原生文件选择框选定程序，放行默认仅建入站规则；阻止默认同时建出站 + 入站规则彻底断网。
- **行内开关与精准删除**：直接切换启用状态，删除时精准定位单条规则不误删同名规则。

## 技术栈

- **桌面框架**：Tauri v2
- **后端**：Rust + `windows` crate (`INetFwPolicy2` / `INetFwRules` / `SHLoadIndirectString`)
- **前端**：React + TypeScript + Fluent UI v9 (`@fluentui/react-components`)

## 本地开发与构建

```powershell
# 安装前端依赖
npm install

# 开发模式（需管理员权限终端，以支持 UAC 提权清单）
npm run tauri dev

# 构建安装包与单文件 exe
npm run tauri build
```
