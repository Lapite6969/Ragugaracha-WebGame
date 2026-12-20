# Topic word data attribution

The topic names and word titles bundled in `topic-###.json` were collected from the public KkuKoWiki topic index and its per-topic `글자별 단어 목록` pages, including their ㄱ–ㅎ pages and any Latin/number pages linked by a topic. Category member titles are included to cover entries that are not present in a letter table.

- Source: [KkuKoWiki topic index](https://kkukowiki.kr/w/주제)
- Data access: public MediaWiki API at `https://kkukowiki.kr/api.php`
- License reported for KkuKoWiki: [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/deed.ko)
- Retrieved: recorded as `fetchedAt` in `index.json`
- Changes: page titles were normalized from underscores to spaces, duplicates were removed, and each topic was sorted for game use. The original word descriptions and page text are not included.

When redistributing these word lists, retain this attribution and comply with CC BY-SA 4.0. The per-topic `index.json` also records the topic page titles and word counts.
