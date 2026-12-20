# Earnings Call Analyzer · 法說會分析器

**管理層說「本季營收下滑」，就代表他們對下一季保守嗎？**

本季數字描述已經發生的事。這套系統把歷史實績、分析師提問和管理層展望分開，讓讀者能從一個語氣分數，回到實際說話的那幾秒，再查同家公司兩季間的差異。

**[試聽三句法說會](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/)　·　[進入互動 Demo](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/demo/)　·　[觀看 57 秒操作影片](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/#demo)**

[![澄嶼科技 2025 年第四季的模擬法說會。左側為摘要，右側為營收展望原句，底部可定位音訊。](assets/analysis.png)](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/demo/?call=8&sentence=2)

*點圖開啟「下季營收成長 8%」的原句。展示使用虛構公司、合成語音與預設分析，可直接操作，無需登入。*

## 從一個數字查回原句

| 想查什麼 | 在展示中怎麼做 |
| --- | --- |
| 8% 是實績還是展望？ | [回到營收展望](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/demo/?call=8&sentence=2)，按播放，聽管理層交代期間與比較基準。 |
| 回答前的等待有多長？ | [查看成本問題的回答](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/demo/?call=8&sentence=9)，從回答跳回提問，核對兩位說話者的交接。 |
| 語氣變樂觀，股價就會上漲嗎？ | [在實測圖移除 D](https://evan0145.github.io/Earnings-Call-Analyzer-Portfolio/#market)，比較移除前後的 1 日相關係數。 |

## 實測發現

在三家公司、七場錄音的 2,938 句逐字稿裡，459 句符合管理層展望的計分條件。複核後，能提供內容的摘要欄位從 **20 / 28 增至 24 / 28**。這衡量的是摘要覆蓋，尚未經獨立人工標註評估準確率。

只有四組相鄰季度可供比較。拿掉其中一組，展望語氣季差與 1 日累積異常報酬的相關係數就從 **−0.498 變為 +0.948**。這個樣本無法支持股價預測。

## 技術文件

| 文件 | 可以核對的設計決策 |
| --- | --- |
| [系統架構](docs/ARCHITECTURE.md) | 音檔、逐字稿、模型與行情如何串接？重新轉錄失敗時，如何保住舊結果？ |
| [研究方法](docs/METHODOLOGY.md) | 哪些句子進入分母？如何計算語速、問答等待與事件日報酬？ |
| [驗證紀錄](docs/VALIDATION.md) | 哪些結果可在瀏覽器重現？測試通過後，哪些問題仍未解決？ |

**正式系統**　在本機以 Python、Flask、SQLite、FFmpeg、faster-whisper 與 Qwen3 執行，前端使用 HTML、CSS 與 JavaScript。

**公開範圍**　此庫提供作品網站、技術文件與靜態展示。互動 Demo 的八場模擬案例和作品頁的七場去識別實測分開呈現。正式錄音、逐字稿、後端程式和模型留在私人環境。
