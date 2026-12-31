# 煙火錄音素材來源（CC0 公有領域）

本網站的煙火音效使用**真實煙火現場錄音**，剪輯、正規化並編碼成 MP3 後放在這個資料夾。
所有原始素材都在 Freesound 上以 **Creative Commons 0（CC0 1.0 公有領域）** 授權發布，
可自由使用、修改與散布（包含商業用途），不強制要求署名。以下保留原始出處以便查閱：

| 用途 | 原始作品 | 作者 | 來源連結 | 授權 |
| --- | --- | --- | --- | --- |
| `boom-1` `boom-2` `reverb-ir` | Three Outdoor Clean Explosions (Fireworks on New Year's Eve 2021) | unfa | https://freesound.org/people/unfa/sounds/613673/ | CC0 1.0 |
| `boom-3` `boom-4` `echo-3` | Fireworks, single bangs like gunshots, summer street, KMR82i, mono, Stratford ON, 10pm | TRP | https://freesound.org/people/TRP/sounds/717864/ | CC0 1.0 |
| `boom-5` `thump-2` | NYE Single Boom.wav | LOVEBURD | https://freesound.org/people/LOVEBURD/sounds/376660/ | CC0 1.0 |
| `boom-6` | single firework.wav | johnnyguitar01 | https://freesound.org/people/johnnyguitar01/sounds/422079/ | CC0 1.0 |
| `boom-7` `thump-1` | Single Firework | richwise | https://freesound.org/people/richwise/sounds/455453/ | CC0 1.0 |
| `boom-8` `whistle-1` | Whistle and Explosion Single_Firework | Rudmer_Rotteveel | https://freesound.org/people/Rudmer_Rotteveel/sounds/336008/ | CC0 1.0 |
| `launch-1` `launch-2` | Firework Single Rocket #2 | Kinoton | https://freesound.org/people/Kinoton/sounds/455547/ | CC0 1.0 |
| `crackle-1` `crackle-3` | Firework 2 | steffcaffrey | https://freesound.org/people/steffcaffrey/sounds/445237/ | CC0 1.0 |
| `crackle-2` | Firework Crackle | LukaCafuka | https://freesound.org/people/LukaCafuka/sounds/750682/ | CC0 1.0 |
| `echo-1` | FRWKRec_Single Firework With City Reverb_Jaku5.wav | jakubp.jp | https://freesound.org/people/jakubp.jp/sounds/552699/ | CC0 1.0 |
| `echo-2` | Firework Water Tower Echo | timsc | https://freesound.org/people/timsc/sounds/169014/ | CC0 1.0 |
| `far-1` `far-2` | Distant Fireworks 1 | ted | https://freesound.org/people/ted/sounds/434225/ | CC0 1.0 |

## 處理方式簡述

- 從原始錄音中挑出底噪低、起音銳利（波峰因數約 11～23 dB）且前後沒有其他爆炸干擾的單發段落。
- 保留真實起音瞬態（只在起音前約 4ms 底噪做極短淡入），尾端用半餘弦曲線淡出到零，避免爆音雜訊。
- `thump-1` / `thump-2`（發射迫擊炮悶響）是由真實爆炸錄音的低頻壓力波以 0.50～0.56 倍速播放並低通濾波產生，不是正弦波合成音。
- `reverb-ir.mp3` 擷取自戶外爆炸後 1.85 秒的自然空氣反射尾段，作為 Web Audio `ConvolverNode` 的空間脈衝響應。
- 所有 MP3 以 44.1 kHz、LAME quality 2（CBR 單聲道 128 kbps／立體聲 160 kbps）編碼。
- `sound-bank.js` 內嵌這些 MP3 的 base64 編碼，讓 `file://` 直接開啟與 GitHub Pages 都能無 CORS 問題地解碼播放；原始 `.mp3` 也保留在同目錄方便直接試聽。
