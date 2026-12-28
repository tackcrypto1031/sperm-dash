# 蟲蟲探險

你是一隻精蟲。12 隻裡只有第一名活下來。three.js + Blender 的網頁競速遊戲，PC 與手機都能玩。

**線上試玩：https://tackcrypto1031.github.io/sperm-dash/**

![蟲蟲探險](public/share.jpg)

```bash
npm install
npm run dev      # 開發；同一個 Wi-Fi 的手機可開終端機顯示的 Network 網址
npm run build    # 產出 dist/，整個資料夾丟到任何靜態空間即可（推上 main 會自動部署到 GitHub Pages）
npm test         # 規則測試
npm run balance  # 模擬不同程度玩家的勝率
node test/e2e.mjs http://localhost:5173/   # 真實瀏覽器操作測試（先開 npm run dev）
```

| | PC | 手機 |
|---|---|---|
| 閃避 | ← → 或 A D | 按住畫面左／右半邊 |
| 加速（存 10 秒） | 空白鍵、↑ 或 W | 閃電按鈕 |
| 暫停／靜音 | Esc／M | 右上按鈕 |

## 流程

選顏色 → 隨機路線（不告知，靠障礙物猜）→ 山洞 → 全黑 → 光點變大 → 全白 → 終點。名次在進洞口時決定，只有第一名活下來。

網址加參數可以指定情況：`?track=esophagus|uterus|intestine`、`?auto=0`（自動駕駛）、`?seed=7`（固定同一場）。結局的設定在 `src/tracks.js`，**想自己玩到的人先不要看**。

## 要改東西時

- 路線、障礙物、冷知識、對手名字：`src/tracks.js`（改完文字跑 `npm run fonts`）
- 速度、暈眩、加速時間等規則：`src/sim.js` 最上面的 `RULES`
- 模型：`tools/build_models.py`。`npm run assets` 全部重做，或 `.venv-blender/bin/python tools/build_models.py corn && sh tools/pack_assets.sh` 只重做一個；`.venv-blender/bin/python tools/pack_blend.py` 可另外產出用 Blender 打開看的 `tools/models.blend`
- 操控介面：原圖在 `tools/ui_src/`（透明 PNG），換圖後跑 `.venv-blender/bin/python tools/pack_ui.py tools/ui_src`；液面、光暈、按下的反應在 `src/style.css` 與 `src/hud.js`

模型與字型工具需要 Python 環境：`uv venv --python 3.11 .venv-blender && uv pip install --python .venv-blender/bin/python bpy==4.5.18 fonttools brotli pillow numpy`

字型：Chiron GoRound TC（SIL OFL，授權檔在 `public/assets/FONT-OFL.txt`）。
