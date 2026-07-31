# 本地测试指南：Web / Android / iOS / 鸿蒙 / 微信小程序

> 面向"没怎么搞过移动端"的读者写的。每一节都先说**能不能做**，再说**怎么做**。
> 环境结论基于 2026-07-31 对本机（Windows 11）的实际检查。

## 先回答最常见的疑问：需要打包成安装包吗？

**测试阶段不需要。**

| 你想做的事 | 需要打包吗 | 用什么 |
|---|---|---|
| 看看界面对不对、点一点、改代码看效果 | ❌ **不需要** | **Expo Go**（手机装个 App，扫码即用） |
| 测推送通知 | ✅ 需要 | Development Build（见 §6） |
| 上架 App Store / Google Play | ✅ 需要 | EAS Build（见 `eas.json`） |

**为什么测试不用打包**：Expo Go 本身就是一个"壳 App"，它把你的 JS 代码下载进去跑。
改一行代码，手机上立刻热更新，不用重新安装。打包（生成 `.apk`/`.ipa` 安装文件）
是给"不在你身边的人"用的——上架、发给测试用户才需要。

## 0. 三个平台的可行性总结（本机实测）

| 平台 | 本机能不能测 | 说明 |
|---|---|---|
| **Web** | ✅ 可以 | 已在用，`npm run dev` |
| **Android 模拟器** | ✅ **可以** | SDK 已装全（含 `adb`/`emulator`/系统镜像），**已有一个 AVD `Nexus_6_API_30`**，只差配环境变量 |
| **Android 真机** | ✅ 可以 | Expo Go 扫码，最省事 |
| **iOS 模拟器** | ❌ Windows 上不行 · ✅ **你的 Mac 上可以** | iOS 模拟器是 Xcode 的一部分，**只有 macOS 版本**，这是苹果的限制，不是配置问题 |
| **iOS 真机** | ✅ 可以（Windows 也行） | Expo Go 扫码即可，不需要 Mac |
| **鸿蒙** | ❌ **现在没东西可测** | 见 §4 |
| **微信小程序** | ❌ **现在没东西可测** | 见 §5 |

---

## 1. Web（最简单，已经在用）

```bash
npm run dev
```

打开 http://localhost:3000 。这会同时起后端 `:4000` 和前端 `:3000`。

---

## 2. Android 模拟器（本机 SDK 已就绪）

### 2.1 一次性配置：设环境变量

你的 Android SDK 装在 `C:\Users\ycyxy\AppData\Local\Android\Sdk`，但 `ANDROID_HOME`
没设、`adb` 不在 PATH 里。**PowerShell 里执行一次**（永久生效）：

```powershell
[Environment]::SetEnvironmentVariable("ANDROID_HOME", "$env:LOCALAPPDATA\Android\Sdk", "User")
[Environment]::SetEnvironmentVariable("Path", "$env:Path;$env:LOCALAPPDATA\Android\Sdk\platform-tools;$env:LOCALAPPDATA\Android\Sdk\emulator", "User")
```

**然后关掉并重开终端**（环境变量只对新开的终端生效）。验证：

```bash
adb version
```

### 2.2 启动模拟器

你已经有一个虚拟机 `Nexus_6_API_30`，直接启动：

```bash
emulator -avd Nexus_6_API_30
```

第一次开机较慢（1-3 分钟）。开好后新开一个终端确认连上了：

```bash
adb devices
```

应该看到 `emulator-5554  device`。

### 2.3 关键一步：告诉 App 后端在哪（不做这步 App 会一直转圈）

**这是最容易踩的坑。** 模拟器里的 `localhost` 指的是**模拟器自己**，不是你的电脑。
Android 模拟器用 `10.0.2.2` 这个特殊地址代表宿主机。

新建 `apps/mobile/.env`：

```
EXPO_PUBLIC_API_URL=http://10.0.2.2:4000
```

### 2.4 跑起来

```bash
npm run dev              # 另开终端，确保后端在跑
npm run dev:mobile       # 启动 Expo
```

Expo 启动后，在它的终端界面里按 **`a`** 键 → 自动装进模拟器并打开。

---

## 3. iOS（你有 Mac，两种方式）

### 3.1 最省事：Expo Go + 真机（不需要 Mac，Windows 上也能做）

1. iPhone 上从 App Store 装 **Expo Go**
2. **手机和电脑连同一个 Wi-Fi**
3. 建 `apps/mobile/.env`，填你电脑的局域网 IP：
   ```
   EXPO_PUBLIC_API_URL=http://192.168.2.205:4000
   ```
   （`192.168.2.205` 是本机当前的局域网 IP，换 Wi-Fi 后会变，用 `ipconfig` 重新查）
4. `npm run dev:mobile`，用 **相机 App 扫终端里的二维码**

> ⚠️ 如果扫码后连不上，多半是 Windows 防火墙挡了。允许 Node.js 通过专用网络，
> 或临时用 `npx expo start --tunnel`（走隧道，慢但能穿透防火墙）。

### 3.2 iOS 模拟器（必须在你的 Mac 上）

在 **Mac** 上：

```bash
# 1. 装 Xcode（App Store 搜 Xcode，很大，10GB+，装完打开一次同意协议）
xcode-select --install

# 2. 把项目拷到 Mac 上（或 git clone），然后
npm install

# 3. 后端也要在 Mac 上跑起来，或者指向 Windows 那台机器的 IP
npm run dev

# 4. apps/mobile/.env 里写（Mac 上模拟器和 Mac 共享网络，localhost 就行）
#    EXPO_PUBLIC_API_URL=http://localhost:4000

# 5. 启动
npm run dev:mobile
```

Expo 界面里按 **`i`** 键 → 自动打开 iOS 模拟器。

---

## 4. 鸿蒙（HarmonyOS）：**现在没有东西可以测**

**诚实结论：装了鸿蒙模拟器也没用，因为这个项目没有任何鸿蒙代码。**

- `harmony/` 目录不存在，代码里搜不到任何 `ohos`/`OpenHarmony` 相关内容
- [`03-ARCHITECTURE-MULTIPLATFORM-PLAN.md`](03-ARCHITECTURE-MULTIPLATFORM-PLAN.md) §2.1 里
  写的是 **RNOH（React Native OpenHarmony）技术方案调研结论**，属于"建议先做 spike 验证"，
  **从来没有实现过**

**如果将来要做**，路径大致是：
1. 装 **DevEco Studio**（华为官方 IDE，自带鸿蒙模拟器）
2. 本项目移动端是 React Native，理论上可以用 RNOH 复用现有代码，
   **但 03 号文档 §2.1 列了 3 个必须先验证的技术不确定点**（Expo 托管工作流与 RNOH 的兼容性、
   `expo-*` 各依赖在鸿蒙运行时下有没有对应实现等），**不做完 spike 不建议直接投入**
3. 华为开发者账号（个人/企业均可注册）

**当前不建议投入**——Phase 1 的移动端本身都还没在真机验证过（见 §7）。

## 5. 微信小程序：**现在也没有东西可以测**

**诚实结论：同上，项目里没有任何小程序代码。**

- 没有 `miniprogram/`、`mp-weixin/` 等目录，代码里搜不到 `wx.` API 调用
- [`03-ARCHITECTURE-MULTIPLATFORM-PLAN.md`](03-ARCHITECTURE-MULTIPLATFORM-PLAN.md) §2.2 是
  **可行性分析**，结论是"值得做，但卡在 ICP 备案需要中国大陆法律实体"——**这是公司层面的
  决策，不是工程能绕开的**，所以一行代码都没写

**如果将来要做**：
1. 装**微信开发者工具**（官方，自带模拟器）
2. 需要小程序 AppID（注册主体决定能不能拿到）
3. 技术上与现有 React Native 代码**零复用**，要用小程序自己的语法重写；
   或者用 `uni-app`/`Taro` 这类跨端框架（03 号文档 §2.2 有对比）
4. **前置阻塞**：服务器域名必须过 ICP 备案，否则小程序连不上后端 API

---

## 6. 测推送通知：这个确实需要打包

推送是唯一一个 **Expo Go 测不了** 的功能：

- Expo Go 在 SDK 53 起移除了 Android 远程推送支持
- iOS 上 Expo Go 从来就不支持远程推送

要测推送必须做 **Development Build**（一个装在手机上的、带你自己原生代码的调试版 App）：

```bash
npx expo install expo-dev-client
npx eas build --profile development --platform android
```

这会在 Expo 云端构建，完成后给你一个二维码/链接下载安装。**需要 Expo 账号（免费）**。

另外后端也要配置真实凭据才能真的发出通知——`.env.example` 里的
`VAPID_*`（Web 推送）和 `EXPO_ACCESS_TOKEN` 目前都是空的，
**没配的时候后端会返回 503 + 配置指引，不会假装成功**。

---

## 7. ⚠️ 开跑前必须知道的三件事

1. **移动端代码从未在任何设备上运行过。** 类型检查通过 ≠ 能跑。
   第一次跑大概率会遇到问题——这是正常的，不是你操作错了。

   **2026-07-31 实测已经修掉三个"一启动就崩"的缺失依赖**，全都是 `tsc --noEmit` 查不出来的
   （类型检查只验证类型，不验证包是否真的躺在磁盘上）：
   - `expo-notifications` / `expo-device`：`package.json` 里声明了，但从没跑过 `npm install`
     装上——`src/lib/push.ts` 一 import 就崩
   - `expo-status-bar`：`expo-router` 内部需要，但没人声明
   - `expo-linking`：同上，`expo-router` 的必需 peer 依赖

   这三个是**一次打包报一个**逐个暴露的。想一次查全，用这条：
   ```bash
   node -e "const p=require('./node_modules/expo-router/package.json');
   for(const k of Object.keys(p.peerDependencies||{})){
     try{require.resolve(k+'/package.json')}catch(e){console.log('缺失:',k)}}"
   ```

   **教训**：类型检查只看类型，不看包是否真的在磁盘上。改完依赖后应该跑一次真实打包：
   ```bash
   cd apps/mobile && npx expo export --platform android --output-dir /tmp/bundle-check
   ```
   这条命令会把整个 App 打成 bundle，任何缺失依赖都会立刻暴露。**比起真机跑一遍，
   这是成本最低的冒烟测试。**

   另外建议定期跑 Expo 官方体检：
   ```bash
   cd apps/mobile && npx expo install --check    # 查依赖版本是否与 SDK 匹配
   ```

2. **`EXPO_PUBLIC_API_URL` 不配就一定连不上后端**，而且**报错很不明显**——
   界面就是一直转圈或者登录失败，不会告诉你"是网络配错了"。见 §2.3 / §3.1。

3. **AI 功能需要 Ollama 在跑**，否则简历解析、职位分析、面试提问都会超时降级。
   ```bash
   ollama serve
   ollama pull qwen3.6:27b        # 模型很大，先确认磁盘空间
   ollama pull nomic-embed-text
   ```
   不跑 Ollama 也能测界面和大部分流程，只是 AI 相关的地方会显示"分析中"或降级文案。

## 8. 最短路径（如果你只想先看一眼移动端长什么样）

```bash
# 1. 建 apps/mobile/.env，填你电脑的局域网 IP
echo "EXPO_PUBLIC_API_URL=http://192.168.2.205:4000" > apps/mobile/.env

# 2. 起后端
npm run dev

# 3. 起 Expo（另开终端）
npm run dev:mobile

# 4. 手机装 Expo Go，扫二维码
```

出问题的话，Expo 终端里按 `j` 可以打开调试器看报错。

---
*作者：Claude · 2026-07-31 · 环境结论基于本机实测*
