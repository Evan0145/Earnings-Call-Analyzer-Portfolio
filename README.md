# Earnings Call Analyzer · 法說會分析器

![Python 3.13、Flask、SQLite、Qwen3-8B](assets/stack.svg)

## Project Overview

**從管理層的展望語氣，研究台股法說會後的相對報酬。**

系統在本機把法說會錄音轉成可逐句回聽的文字，區分歷史實績、分析師提問與管理層展望。散布圖上的每組語氣季差都能追溯到同一家公司的兩場法說會，逐句核對語氣變化的來源。

## Live Demo

**[互動展示](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/demo/)　·　[試聽三句法說會](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/)　·　[57 秒操作影片](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/#demo)**

[![澄嶼科技模擬法說會，營收展望與第 10 秒的逐字稿同步反白](assets/analysis.png)](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/demo/?call=8&sentence=2)

[回聽 00:10 的營收展望](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/demo/?call=8&sentence=2)。**8%** 是下季營收預估增幅，**+0.65** 是措辭的示範分數。Demo 使用八場虛構案例、合成語音與預設分析，免登入。

## System Architecture

```mermaid
flowchart TD
    A["法說會錄音"] --> B["逐字稿與詞級時間"]
    A --> C["發聲區間與講者分群"]
    B --> D["對齊原句與問答"]
    C --> D
    D --> E["語氣、摘要與聲音特徵"]
    E --> F["逐句回聽與跨季比較"]
    F --> H["市場反應分析"]
    G["個股與大盤行情"] --> H
```

## Technology Stack

| 選型 | 用途與取捨 |
| --- | --- |
| FFmpeg · faster-whisper large-v3 | 統一音訊格式，保留詞級時間供跳播。GPU 記憶體不足時降低推論精度重試。 |
| Silero VAD · sherpa-onnx | 分辨發聲與換人。講者群號只在單場有效，職務仍需語境判斷。 |
| Qwen3-8B | 在本機判讀展望，保留引文供複核。模型仍可能混淆營收占比與成長率。 |
| Python · Flask · SQLite | 以交易切換稿件與分析版本，重跑失敗仍可讀舊稿。單機工作依序執行。 |
| HTML · CSS · JavaScript | 同一套介面支援本機分析與靜態展示。公開站從 JSON 讀取案例，無即時推論。 |

## Core Methodology

- **展望語氣**　僅計入管理層談未來的句子。中性計零分，歷史實績與提問不占分母。以本季均分減上季均分衡量變化。
- **聲音特徵**　有效語速以發聲秒數為分母。直接回答與主持人代問分開統計，用中位絕對偏差（MAD）標出[等待偏長的回答](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/demo/?call=8&sentence=9)。
- **事件研究**　每日個股報酬扣除大盤報酬得到異常報酬（AR），按交易日加總為累積異常報酬（CAR）。盤後會議從下一交易日起算。

## Research Findings

[三家公司、七場真實錄音的去識別實測](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/#results)共 2,938 句，459 句符合展望計分條件。固定逐字稿和時間戳，調整角色辨識與展望複核後，新增的四格摘要都來自營收展望。

| 指標 | 複核前 | 複核後 |
| --- | ---: | ---: |
| 摘要覆蓋率 | 71.4%<br>20/28 格 | **85.7%**<br>24/28 格 |
| 營收展望覆蓋率 | 28.6%<br>2/7 場 | **85.7%**<br>6/7 場 |
| 角色未知句數 | 100 | **43** |

## Validation

以 pytest 檢查財務引文、重跑失敗與事件窗口，以 Playwright 驗證跳播、跨季和匯出。私人庫的 Windows CI 整合基準通過 **305 項 pytest**，排除 1 項需本機 PDF 的測試。CI 未執行 GPU 推論。

## Limitations

摘要覆蓋率只衡量欄位是否有內容，判讀準確率仍需獨立標註。市場研究僅有兩家公司、四組相鄰季差。[移除案例 D](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/#market) 後，語氣季差與 1 日 CAR 的相關係數由 **−0.498 變成 +0.948**。樣本不足以支持股價預測。

## Documentation

- [系統架構](docs/ARCHITECTURE.md)　時間對齊、推論快取與稿件版本管理
- [研究方法](docs/METHODOLOGY.md)　語氣季差、MAD 門檻與三日 CAR 算例
- [驗證紀錄](docs/VALIDATION.md)　失敗案例、逐筆移除分析與後續研究

正式錄音、逐字稿、後端原始碼及模型均留在私人環境。
