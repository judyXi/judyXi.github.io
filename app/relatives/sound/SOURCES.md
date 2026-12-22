# 過年親戚連環問：聲音從哪裡來

2026-12-23 整理。這裡只有兩種來源：用程式從零算出來的，和作者放棄權利的 CC0 錄音。都可以改、可以商用，不用標名字；CC0 那一份還是寫在結果頁最下面。

沒有用取樣包、音色庫或 AI 音樂服務。

## CC0 錄音

| 名稱 | 作者 | 頁面 | 授權 |
|---|---|---|---|
| 100 CC0 SFX | rubberduck | https://opengameart.org/content/100-cc0-sfx | CC0 1.0，https://creativecommons.org/publicdomain/zero/1.0/ |

## 每個檔案

| 檔案 | 什麼時候響 | 來源 |
|---|---|---|
| music-b.mp3 | 整局的音樂「圍爐鑼鼓」 | 程式合成 |
| music-b-tense1.mp3、music-b-tense2.mp3 | 越來越緊的兩層 | 程式合成 |
| press.mp3 | 按下回答 | 程式合成 |
| good.mp3 | 答得漂亮 | 程式合成，疊 CC0 的 dishes_03 |
| bad.mp3 | 踩雷、沒接到 | 程式合成，疊 CC0 的 pot_01 |
| special.mp3 | 放貓 | 程式合成，疊 CC0 的 spring_04、dishes_01、glass_04、dishes_02 |
| end.mp3 | 一局結束 | 程式合成，疊 CC0 的 gong_01 |
| tick-last.mp3 | 圍攻、下桌前開始的鼓 | 程式合成 |
| ding.mp3 | 連問擋下一句，連擋一次高半音 | 程式合成（relatives-sfx.py） |
| clear.mp3 | 圍攻六句全擋下 | 程式合成（relatives-sfx.py） |
| gift.mp3 | 拿到紅包、外送員全擋下 | 程式合成（relatives-sfx.py），疊 CC0 的 paper_04 |
| break.mp3 | 連擊斷掉 | 程式合成（relatives-sfx.py） |
| doorbell.mp3 | 外送員按門鈴 | 程式合成（relatives-sfx.py） |
| rise.mp3 | 最後十秒的前一秒 | 程式合成（relatives-sfx.py） |
| boom.mp3 | 畫面縮緊的那一刻 | 程式合成（relatives-sfx.py） |
| heart.mp3 | 最後十秒每秒一下的心跳 | 程式合成（relatives-sfx.py） |

從 music-b 到 tick-last 是幾個小遊戲共用的聲音，從 ding 到 heart 是這個遊戲自己加的，用 `scripts/relatives-sfx.py` 可以重做。
