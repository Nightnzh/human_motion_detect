# 即時人類手勢與臉部表情辨識系統

![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6.2-646CFF?logo=vite&logoColor=white)
![MediaPipe](https://img.shields.io/badge/MediaPipe-Tasks%20Vision-0097A7)
![Vitest](https://img.shields.io/badge/Vitest-3.0-6E9F18?logo=vitest&logoColor=white)

一套基於 **MediaPipe Tasks Vision（`HandLandmarker` & `FaceLandmarker`）**、**React 19**、**TypeScript** 與 **Vite** 建置的即時手勢與臉部表情雙重辨識網頁系統。全程於瀏覽器端進行推論與視覺化渲染，無須後端伺服器，並支援 **即時攝影機**、**圖片／影片上傳** 與免鏡頭的 **互動模擬模式**。

---

## 目錄

- [系統特色](#系統特色)
- [支援的 12 種手勢](#支援的-12-種手勢)
- [支援的 8 種臉部表情與 6 項臉部特徵指標](#支援的-8-種臉部表情與-6-項臉部特徵指標)
- [技術棧](#技術棧)
- [專案架構](#專案架構)
- [快速開始](#快速開始)
- [使用模式說明](#使用模式說明)
- [自動化測試](#自動化測試)
- [常見問題與排解](#常見問題與排解)

---

## 系統特色

- **手部 21 關鍵點 + 臉部 478 關鍵點與 52 項 ARKit Blendshape 即時追蹤**
  - 同步整合 MediaPipe `HandLandmarker`（支援單手或雙手）與 `FaceLandmarker`（啟用 `outputFaceBlendshapes: true`）。
  - 優先載入專案內建的本地 `/wasm` 與 `/models/*.task` 資產，離線或受限環境也能穩定執行；若本地檔案不存在則自動切換至官方 CDN，並支援 GPU 加速與 CPU 自動降級。
- **幾何與 Blendshape 混合分類引擎**
  - 手勢引擎透過 3D 掌心尺度正規化、關節彎曲角度與腕部距離比判定五指伸直／彎曲狀態，準確區分相似手勢（如 `ok_sign`、`pinch`、`closed_fist`、`rock_on` 與 `i_love_you`）。
  - 表情引擎解析 ARKit Blendshape 權重並計算 6 項即時臉部特徵指標，區分雙眼眨眼與單眼眨眼、嘟嘴與驚訝，並在低激活度時平穩回落為自然神態。
- **雙時序防抖平滑（Temporal Smoothing）**
  - `GestureSmoother` 與 `ExpressionSmoother` 皆採用滑動視窗多數決、連續穩定幀數遲滯（Hysteresis）與 EMA 信心度平滑，消除單幀抖動與標籤閃爍。
- **雙層不反轉鏡像疊加繪製**
  - `renderHandsOverlay`（支援 `skipClear` 疊加）與 `renderFacesOverlay` 均於鏡像模式時直接透過 `(1 - x) * width` 計算座標，確保節點編號、手勢標籤與表情徽章文字始終正向清晰。
- **暗色工作站級遙測介面**
  - 提供即時 FPS、推論延遲（ms）、偵測手數／臉數、五指即時狀態卡片、6 項臉部特徵進度條、整合式「手勢／表情」歷程紀錄，以及可互動點擊預覽的圖鑑指南。

---

## 支援的 12 種手勢

| 圖示 | ID | 中文名稱 | 英文名稱 | 說明 |
| :---: | :--- | :--- | :--- | :--- |
| 🖐️ | `open_palm` | 張開手掌 | Open Palm | 五指完全伸直並自然張開 |
| ✊ | `closed_fist` | 握拳 | Closed Fist | 五指均彎曲收攏成拳 |
| 👍 | `thumbs_up` | 比讚 | Thumbs Up | 大拇指向上伸直，其餘四指彎曲 |
| 👎 | `thumbs_down` | 倒讚 | Thumbs Down | 大拇指向下伸直，其餘四指彎曲 |
| ✌️ | `victory` | 剪刀手 | Victory | 食指與中指伸直張開成 V 字 |
| ☝️ | `pointing_up` | 食指指上 | Pointing Up | 食指向上伸直，其餘手指彎曲 |
| 👌 | `ok_sign` | OK 手勢 | OK Sign | 拇指與食指指尖輕觸成圓，中指、無名指與小指伸直 |
| 🤘 | `rock_on` | 搖滾手勢 | Rock On | 食指與小指伸直，中指、無名指與拇指彎曲 |
| 🤟 | `i_love_you` | 愛你手勢 | I Love You | 拇指、食指與小指伸直，中指與無名指彎曲 |
| 3️⃣ | `three_fingers` | 數字 3 | Three Fingers | 食指、中指與無名指伸直，其餘彎曲 |
| 4️⃣ | `four_fingers` | 數字 4 | Four Fingers | 食指至小指四指伸直，大拇指內收 |
| 🤏 | `pinch` | 捏合手勢 | Pinch | 拇指與食指指尖捏合，其餘三指彎曲 |

> 若當下畫面手勢處於過渡或不明確姿態，系統會安全回傳 `unknown`（偵測中）。

---

## 支援的 8 種臉部表情與 6 項臉部特徵指標

### 支援的臉部表情

| 圖示 | ID | 中文名稱 | 英文名稱 | 說明 |
| :---: | :--- | :--- | :--- | :--- |
| 😊 | `happy` | 開心微笑 | Happy | 嘴角自然上揚展現愉悅笑容 |
| 😮 | `surprised` | 驚訝 | Surprised | 睜大雙眼、揚起眉毛並張開嘴巴 |
| 😠 | `angry` | 生氣 | Angry | 眉頭深鎖下壓，雙眼微瞇 |
| 😢 | `sad` | 難過 | Sad | 嘴角明顯下垂、雙唇微抿呈現低落神情 |
| 😉 | `wink` | 眨眼 | Wink | 單眼閉合、另一眼張開的俏皮眨眼 |
| 😖 | `disgusted` | 厭惡 | Disgusted | 皺起鼻翼與眉心並上提上唇 |
| 😗 | `pout` | 嘟嘴 | Pout | 雙唇向前嘟起收攏 |
| 😐 | `neutral` | 平靜自然 | Neutral | 五官放鬆、保持自然平靜神態 |

### 即時臉部特徵量表（`FacialMetrics`）

側邊欄 `FaceStatusPanel` 會即時顯示以下 6 項 `[0% ~ 100%]` 量化指標：

- **微笑程度**（`smile`）
- **張口程度**（`mouthOpen`）
- **揚眉程度**（`browRaise`）
- **皺眉程度**（`browFurrow`）
- **左眼閉合**（`leftEyeBlink`）
- **右眼閉合**（`rightEyeBlink`）

---

## 技術棧

| 類別 | 套件 / 工具 | 用途 |
| :--- | :--- | :--- |
| 前端框架 | `react` / `react-dom` `^19.0.0` | 互動介面與狀態管理 |
| 開發語言 | `typescript` `^5.7.3` | 嚴格靜態型別與模組契約 |
| 電腦視覺 | `@mediapipe/tasks-vision` `^0.10.22-rc.20250304` | `HandLandmarker` 與 `FaceLandmarker` WASM/WebGL 推論 |
| 圖示庫 | `lucide-react` `^0.475.0` | 控制列與狀態面板向量圖示 |
| 建置工具 | `vite` `^6.2.0` + `@vitejs/plugin-react` | HMR 開發伺服器與最佳化打包 |
| 測試框架 | `vitest` `^3.0.7` + `jsdom` | 幾何分類、時序平滑與渲染邏輯單元測試 |

---

## 專案架構

```text
human_motion_detect/
├── public/
│   ├── models/
│   │   ├── hand_landmarker.task          # MediaPipe 手部關鍵點模型
│   │   └── face_landmarker.task          # MediaPipe 臉部關鍵點與表情模型
│   └── wasm/                             # MediaPipe Vision WASM 執行時期檔案
├── src/
│   ├── types/
│   │   ├── gesture.ts                    # 手勢、渲染選項與系統偵測設定型別契約
│   │   └── face.ts                       # 臉部表情、指標、偵測結果與渲染設定型別契約
│   ├── core/                             # 純 TypeScript 演算法核心（無 DOM 相依）
│   │   ├── gestureCatalog.ts             # 12 種手勢中英雙語中繼資料
│   │   ├── geometry.ts                   # 2D/3D 向量、距離、關節角度與掌尺正規化
│   │   ├── fingerState.ts                # 五指伸直／彎曲狀態判定
│   │   ├── classifier.ts                 # 12 種手勢幾何分類與信心度計算
│   │   ├── smoother.ts                   # 手勢時序平滑（GestureSmoother）
│   │   ├── presets.ts                    # 12 種手勢 21 點模擬骨架產生器
│   │   ├── expressionCatalog.ts          # 8 種表情中英雙語中繼資料
│   │   ├── expressionClassifier.ts       # ARKit Blendshape 指標提取與表情分類
│   │   ├── expressionSmoother.ts         # 表情時序平滑（ExpressionSmoother）
│   │   ├── facePresets.ts                # 8 種表情 478 點輪廓與 Blendshape 產生器
│   │   ├── index.ts                      # 核心模組統一匯出
│   │   └── __tests__/                    # 核心演算法單元測試（5 個測試檔）
│   ├── vision/                           # MediaPipe 封裝、攝影機與 Canvas 繪製
│   │   ├── handTracker.ts                # HandTracker（VIDEO/IMAGE 模式、單調時間戳保護）
│   │   ├── faceTracker.ts                # FaceTracker（Blendshape 輸出、單調時間戳保護）
│   │   ├── cameraController.ts           # CameraController（裝置列舉與繁中權限錯誤訊息）
│   │   ├── canvasRenderer.ts             # renderHandsOverlay（分指配色骨架與正向標籤）
│   │   ├── faceCanvasRenderer.ts         # renderFacesOverlay（臉部輪廓、框線與表情徽章）
│   │   ├── index.ts                      # 視覺模組統一匯出
│   │   └── __tests__/                    # 視覺與渲染單元測試（5 個測試檔）
│   ├── components/
│   │   ├── TelemetryBar.tsx              # 頂部系統狀態、FPS、延遲、手數與臉數遙測列
│   │   ├── StageViewport.tsx             # 16:9 主視埠、模式切換頁籤與浮動 HUD
│   │   ├── ControlBar.tsx                # 鏡頭／媒體／模擬控制與視覺化微調列
│   │   ├── HandStatusPanel.tsx           # 左右手即時五指狀態與信心度卡片
│   │   ├── FaceStatusPanel.tsx           # 即時表情卡片、6 項特徵量表與 8 種表情快速預覽
│   │   ├── GestureHistory.tsx            # 手勢／表情整合歷程時間軸
│   │   └── GestureGuide.tsx              # 12 種手勢互動圖鑑指南
│   ├── styles/
│   │   └── global.css                    # 暗色工作站風格響應式樣式
│   ├── App.tsx                           # 主應用程式與資源生命週期管理
│   └── main.tsx                          # React 進入點
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── vitest.config.ts
```

---

## 快速開始

### 環境需求

- **Node.js 20+**（建議使用 LTS 或較新版本）
- **npm 10+**
- 支援 WebGL 與 WebAssembly 的現代瀏覽器（Chrome、Edge、Safari、Firefox）

### 安裝與啟動

```bash
# 1. 下載專案
git clone https://github.com/Nightnzh/human_motion_detect.git
cd human_motion_detect

# 2. 安裝相依套件
npm install

# 3. 啟動開發伺服器
npm run dev
```

啟動後於瀏覽器開啟終端機顯示的網址（預設為 `http://localhost:5173`）。

### 可用指令一覽

| 指令 | 說明 |
| :--- | :--- |
| `npm run dev` | 啟動 Vite 開發伺服器（支援 HMR 熱更新） |
| `npm run typecheck` | 執行 `tsc --noEmit` 進行全專案 TypeScript 型別檢查 |
| `npm test` | 執行 `vitest run` 跑完所有核心與視覺單元測試 |
| `npm run build` | 先執行型別檢查，再打包正式版本至 `dist/` |
| `npm run preview` | 預覽 `dist/` 正式建置產物 |
| `npm run copy-wasm` | 從 `node_modules/@mediapipe/tasks-vision/wasm` 同步 WASM 檔案至 `public/wasm/` |

---

## 使用模式說明

1. **即時攝影機（Webcam）**
   - 點擊「啟動即時攝影機」並授權瀏覽器攝影機權限，可切換裝置鏡頭、開啟／關閉鏡像翻轉，並同時偵測手勢與臉部表情。
2. **圖片 / 影片上傳（Upload）**
   - 支援上傳本機圖片（單張靜態分析）或影片（逐幀串流分析並提供播放／暫停控制）。
3. **互動模擬模式（Demo）**
   - 無須實體攝影機即可即時體驗：可切換 12 種手勢、左右手、雙手模擬，以及 8 種臉部表情，也能直接點擊側邊欄的手勢或表情卡片即時預覽，並完整驗證分類引擎、時序平滑與 Canvas 疊加繪製管線。

---

## 自動化測試

專案包含 **10 個測試檔案、共 51 項單元測試**，涵蓋核心演算法與視覺渲染管線：

- `src/core/__tests__/`：
  - `geometry.test.ts`、`fingerState` 相關分類測試 (`classifier.test.ts`)、`smoother.test.ts`
  - `expressionClassifier.test.ts`、`expressionSmoother.test.ts`
- `src/vision/__tests__/`：
  - `cameraController.test.ts`、`canvasRenderer.test.ts`、`handTracker.test.ts`
  - `faceCanvasRenderer.test.ts`、`faceTracker.test.ts`

```bash
npm run typecheck && npm test
```

---

## 常見問題與排解

- **無法啟用攝影機？**
  - 瀏覽器僅於 `localhost` 或 `https://` 安全環境提供 `navigator.mediaDevices.getUserMedia` 權限；請確認未在其他應用程式佔用鏡頭，並檢查瀏覽器權限設定。
- **初次載入模型較慢或離線環境能否執行？**
  - 本專案已預先將 `vision_wasm_*.wasm`、`hand_landmarker.task` 與 `face_landmarker.task` 納入 `public/`，離線亦可在本地伺服器中運行。
- **效能與準確度調整**
  - 可於控制列依需求關閉其中一項偵測（「手勢偵測」或「臉部表情」），或調整最大偵測手數、偵測信心度門檻與平滑視窗大小。
