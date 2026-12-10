# Hitofushi

노래 한 소절(ひとふし)씩 일본어 단어와 한자를 배우는 개인용 단어장 웹앱.

`songs/예시곡.txt`는 지어낸 문장으로 만든 예시입니다. 실제 가사는 이 저장소에 없습니다.

## 한자 자료

`kanji.json`은 아래 자료를 합쳐 만든 파일입니다. 만드는 방법은 `tools/한자자료만들기.py`에 있습니다.

- 음훈: 常用漢字表 ([cjkvi-tables](https://github.com/cjkvi/cjkvi-tables)), 상용한자가 아닌 글자는 [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project)
- 부수, 획수: KANJIDIC2 (Electronic Dictionary Research and Development Group, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/))
- 글자를 이루는 부품: [KanjiVG](http://kanjivg.tagaini.net) (Copyright © 2009-2011 Ulrich Apel, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/))
- 부품의 한국 훈음: [libhangul](https://github.com/libhangul/libhangul) `data/hanja/hanja.txt` (Copyright © 2005, 2006 Choe Hwanjin, BSD 3-Clause)
- 일본 신자체와 한국 정자의 연결: [Unihan](https://www.unicode.org/charts/unihan.html) (Unicode, Inc., Unicode License v3)

`kanji.json`은 KANJIDIC2와 KanjiVG를 따라 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 라이선스를 따릅니다.
