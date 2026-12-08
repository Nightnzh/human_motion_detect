# 即時人類手勢辨識系統

基於 **MediaPipe Tasks Vision (HandLandmarker)**、**React 19**、**TypeScript** 與 **Vite** 打造的即時人類手勢辨識與關鍵點視覺化系統。支援即時攝影機推論、圖片／影片檔案分析，以及無須攝影機即可體驗的互動模擬模式。

## 系統特色

- **即時 21 點手部關鍵點偵測**：整合 MediaPipe HandLandmarker（優先使用本地 `/wasm` 與 `/models/hand_landmarker.task`，若無法取得則自動切換官方 CDN，並支援 WebGL GPU 加速與 CPU 自動降級）。
- **多模式輸入支援**：
  - **即時攝影機**：支援多鏡頭切換、1280×720 30fps 擷取與鏡像預覽。
  - **圖片 / 影片上傳**：支援靜態影像與本機影片逐幀辨識。
  - **互動模擬模式**：內建 12 種手勢的 21 節點動態骨架模型，即時透過完整辨識管線運行，無攝影機也能驗證與操作。
- **高穩定度幾何分類與時序平滑**：
  - 以手掌尺度正規化（手腕至中指掌指關節距離）與關節彎曲角度判斷手指伸展狀態，適用不同手掌大小與左右手。
  - 內建滑動視窗多數決、連續幀遲滯（Hysteresis）與信心度指數移動平均（EMA），有效消除單幀閃爍。
- **不反轉文字的鏡像繪製**：`renderHandsOverlay` 透過正規化座標 `(1 - x) * width` 進行鏡像映射，確保關鍵點編號（0–20）與手勢標籤始終正向清晰。

## 支援的 12 種手勢

| 手勢 | 中文名稱 | 英文名稱 | 說明 |
| :---: | :--- | :--- | :--- |
| 🖐️ | 張開手掌 | Open Palm | 五指完全伸直並自然張開 |
| ✊ | 握拳 | Closed Fist | 五指均彎曲收攏成拳 |
| 👍 | 比讚 | Thumbs Up | 大拇指向上伸直，其餘四指彎曲 |
| 👎 | 倒讚 | Thumbs Down | 大拇指向下伸直，其餘四指彎曲 |
| ✌️ | 剪刀手 | Victory | 食指與中指伸直張開成 V 字 |
| ☝️ | 食指指上 | Pointing Up | 食指向上伸直，其餘手指彎曲 |
| 👌 | OK 手勢 | OK Sign | 拇指與食指指尖輕觸成圓，中指、無名指與小指伸直 |
| 🤘 | 搖滾手勢 | Rock On | 食指與小指伸直，中指、無名指與拇指彎曲 |
| 🤟 | 愛你手勢 | I Love You | 拇指、食指與小指伸直，中指與無名指彎曲 |
| 3️⃣ | 數字 3 | Three Fingers | 食指、中指與無名指伸直，其餘彎曲 |
| 4️⃣ | 數字 4 | Four Fingers | 食指至小指四指伸直，大拇指內收 |
| 🤏 | 捏合手勢 | Pinch | 拇指與食指指尖捏合，其餘三指彎曲 |

## 系統架構

```text
human_motion_detect/
├── public/
│   ├── models/hand_landmarker.task   # MediaPipe 手部關鍵點模型（含 CDN 自動備援）
│   └── wasm/                         # MediaPipe Vision WASM 執行時期檔案
├── src/
│   ├── types/gesture.ts              # 跨模組共享型別契約
│   ├── core/                         # 純 TypeScript 手勢辨識與平滑引擎
│   │   ├── gestureCatalog.ts         # 12 種手勢中英雙語中繼資料
│   │   ├── geometry.ts               # 2D/3D 向量、距離、關節角度與掌尺正規化
│   │   ├── fingerState.ts            # 五指伸直/彎曲狀態判定
│   │   ├── classifier.ts             # 12 種手勢幾何分類與信心度計算
│   │   ├── smoother.ts               # 時序平滑與遲滯防抖 (GestureSmoother)
│   │   └── presets.ts                # 12 種手勢 21 點模擬骨架產生器
│   ├── vision/                       # MediaPipe 追蹤、攝影機控制與 Canvas 繪製
│   │   ├── handTracker.ts            # HandTracker（VIDEO/IMAGE 模式、單調時間戳保護）
│   │   ├── cameraController.ts       # CameraController（裝置列舉與權限錯誤處理）
│   │   └── canvasRenderer.ts         # renderHandsOverlay（分指配色骨架與正向標籤）
│   ├── components/                   # 即時遙測列、視埠、控制列與側邊資訊面板
│   ├── styles/                       # 暗色工作站風格樣式
│   ├── App.tsx                       # 主應用程式與生命週期管理
│   └── main.tsx                      # React 進入點
├── package.json
├── tsconfig.json
├── vite.config.ts
└── vitest.config.ts
```

## 快速開始

### 環境需求

- Node.js 20+（建議使用 LTS 或較新版本）
- npm 10+

### 安裝套件

```bash
npm install
```

### 啟動開發伺服器

```bash
npm run dev
```

開啟瀏覽器前往終端機顯示的本機網址（預設為 `http://localhost:5173`）。

### 執行單元測試與型別檢查

```bash
npm run typecheck
npm test
```

### 建置正式版本

```bash
npm run build
npm run preview
```
