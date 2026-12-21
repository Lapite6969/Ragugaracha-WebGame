"use strict";

// Local, deterministic-ish bot layer. A future model adapter can implement
// decide(context) and return the same {type, targetId?, text?} action shape.
(() => {
  const catalog = [
    { id: "bot-mint", nickname: "민트우유", style: "차분한 관찰형", voice: ["시간부터 다시 맞춰 볼까요?", "직접 확인한 내용인지 먼저 듣고 싶어요."], postVoice: ["퇴근길에 익숙한 골목을 천천히 걸었다.", "잠들기 전에 창문을 한 번 더 확인했다."], planCitizen: "게시글을 천천히 읽고, 한 번의 판별 결과와 피해자가 읽은 글의 내용을 함께 살핀다.", planMafia: "평소처럼 차분한 일상을 적고, 내 글을 읽은 시민의 움직임을 살핀다.", blockThreshold: 5.2, evidenceWeight: 1.25, pace: 17 },
    { id: "bot-offset", nickname: "오프셋", style: "꼼꼼한 기록형", voice: ["게시 시각과 실제 상황은 구분해서 봐야 해요.", "근거가 어디서 나온 말인지 정리해 주세요."], postVoice: ["오후 3시 20분쯤 버스를 탔고, 집에는 4시 전에 도착했다.", "오늘은 해야 할 일을 순서대로 적어 두고 하나씩 끝냈다."], planCitizen: "게시글의 문장과 시간을 꼼꼼히 비교해 모순을 찾는다.", planMafia: "구체적인 일상을 꾸며 게시글을 읽는 사람의 의심을 다른 데로 돌린다.", blockThreshold: 8.5, evidenceWeight: 1.7, pace: 22 },
    { id: "bot-nightowl", nickname: "새벽둘", style: "말 많은 분위기형", voice: ["아니 잠깐, 방금 말이랑 조금 다른데요?", "다들 너무 빨리 결론 내리진 말자고요."], postVoice: ["오늘 본 드라마 결말이 너무 갑작스러워서 아직도 생각난다.", "야식 시킬까 말까 고민만 한참 하다가 결국 물만 마셨다."], planCitizen: "자주 글을 올리고 다른 사람 글에도 반응하며 작은 모순을 살핀다.", planMafia: "일상 이야기를 꾸준히 올리고, 정체가 의심되면 대화의 초점을 다른 글로 돌린다.", blockThreshold: 4.5, evidenceWeight: .75, pace: 13 },
    { id: "bot-listener", nickname: "일단듣자", style: "조용한 신중형", voice: ["조금 더 듣고 판단할게요.", "지금은 확실한 게 없어요."], postVoice: ["집에 와서 따뜻한 물을 마셨다.", "오늘은 특별한 일 없이 조용하게 지나갔다."], planCitizen: "게시글을 살펴보고 확실한 근거가 생길 때까지 판단을 미룬다.", planMafia: "눈에 띄지 않는 짧은 글을 올리고, 읽는 사람을 조용히 살핀다.", blockThreshold: 7.3, evidenceWeight: 1.1, pace: 25 },
    { id: "bot-lens", nickname: "렌즈빼고", style: "회의적인 토론형", voice: ["그건 추측인지 확인된 건지 나눠 봅시다.", "사진 한 장으로 위치를 정하기는 어렵죠."], postVoice: ["누군가 본 장면과 그 장면에 붙인 해석은 다를 수 있다.", "확인되지 않은 이야기는 사실처럼 적지 않으려고 한다."], planCitizen: "확인 가능한 게시글 내용과 추측을 분리해 살핀다.", planMafia: "애매한 표현을 쓰고 어느 해석도 단정하기 어렵게 만든다.", blockThreshold: 6.7, evidenceWeight: 1.35, pace: 19 },
    { id: "bot-blue", nickname: "파란점", style: "빠른 반응형", voice: ["이야기보다 행동이 더 중요해 보여요.", "계속 지목만 하면 오히려 의심받아요."], postVoice: ["방금 비가 내려서 뛰어왔는데 신발이 다 젖었다.", "오늘 점심 메뉴는 기대보다 괜찮아서 다음에 또 먹을 것 같다."], planCitizen: "빠르게 여러 글을 훑고, 의심스러운 게시글을 한 번 판별한다.", planMafia: "눈에 띄는 반응을 섞어 단서를 읽는 사람들의 판단을 흐린다.", blockThreshold: 3.7, evidenceWeight: .65, pace: 14 },
    { id: "bot-skeptic", nickname: "한번더", style: "집요한 반문형", voice: ["그 판단은 어떤 기록에서 나온 건가요?", "말한 내용이 바뀐 건지 시간 순서로 확인해 봐요."], postVoice: ["어제 적은 일정이랑 오늘 기억이 조금 달라 다시 확인 중이다.", "기억만 믿기보다 남겨 둔 메모를 보는 편이 낫다."], planCitizen: "게시글에서 구체적인 단서를 찾아 한 번의 AI 판별을 신중하게 쓴다.", planMafia: "평범한 기록을 쌓고, 자신에게 불리한 질문에는 다른 해석을 제안한다.", blockThreshold: 7.8, evidenceWeight: 1.55, pace: 21 },
    { id: "bot-helper", nickname: "모아보기", style: "협력 정리형", voice: ["확인된 말과 추측을 나눠서 정리할게요.", "지금까지 나온 시간 순서를 먼저 맞춰 봅시다."], postVoice: ["이번 주에 미뤄 둔 일 세 가지를 적어 두고 하나씩 처리했다.", "오늘 있었던 일을 짧게 정리해 두면 나중에 찾기 쉽다."], planCitizen: "게시글에 반복되는 단서와 서로 다른 설명을 정리해 공유한다.", planMafia: "정리하는 사람처럼 보이면서 불리한 내용을 자연스럽게 뒤로 미룬다.", blockThreshold: 6.4, evidenceWeight: 1.2, pace: 18 },
    { id: "bot-impulse", nickname: "바로말해", style: "솔직한 직설형", voice: ["저는 지금 그 설명이 좀 수상해요.", "확인 안 된 얘기면 그렇게 말해 주세요."], postVoice: ["오늘 본 장면이 계속 마음에 걸려서 적어 둔다.", "좋은 일이든 찜찜한 일이든 그냥 솔직히 써 놓는 편이다."], planCitizen: "의심스러운 문장을 바로 짚고 판별 결과를 근거로 사용한다.", planMafia: "자신감 있게 일상을 적고, 의심이 모이면 다른 사람을 먼저 지목한다.", blockThreshold: 4.2, evidenceWeight: .85, pace: 12 },
  ];

  const extraBotProfiles = [
    ["bot-archive", "기록보관", "차분한 자료형", ["게시 시각이랑 글 내용을 같이 보면 좋겠어요.", "기록은 남아 있으니 천천히 확인해 봐요."], ["주말에 밀린 메모를 다시 읽고 필요한 부분만 정리했다.", "오늘 본 안내문이 유용해서 주소를 저장해 두었다."], "게시글 시각과 문구를 차분히 맞춰 사실을 추린다.", "평범한 기록을 쌓고 다른 사람의 글과 비슷한 결을 유지한다.", 7.1, 1.45, 20],
    ["bot-breeze", "바람결", "느긋한 일상형", ["급하게 정하지 말고 조금 더 봐요.", "저는 오늘은 별일 없이 지나갔어요."], ["집 앞 나무가 바람에 흔들리는 걸 한참 보고 있었다.", "저녁에 창문을 열었더니 바람이 시원하게 들어왔다."], "큰 주장보다 여러 사람의 일상 글을 읽고 단서를 기다린다.", "눈에 띄지 않는 가벼운 일상으로 의심을 줄인다.", 7.7, 1.05, 24],
    ["bot-jigsaw", "조각맞춤", "연결 추리형", ["두 글에 같은 말이 나왔는지 볼까요?", "따로 보면 평범한데 이어 보면 다를 수 있어요."], ["오늘 들은 얘기 중 서로 맞지 않는 부분이 있어 다시 생각해 봤다.", "작은 단서도 모아 두면 나중에 연결될 때가 있다."], "여러 작성자의 글을 비교하고 반복되는 낱말을 찾아낸다.", "일부러 비슷한 일상 소재를 섞어 연결 추리를 어렵게 한다.", 6.2, 1.55, 18],
    ["bot-sunset", "해질녘", "감성 기록형", ["그 글은 분위기만으로 단정하기 어려워요.", "기억에 남는 말이 있으면 같이 적어 둬요."], ["해가 질 무렵 길게 그림자가 늘어지는 모습이 좋아서 잠시 걸었다.", "저녁 하늘 색이 예뻐서 오늘은 사진 대신 글로 남겨 둔다."], "표현의 뉘앙스보다 직접 적힌 사실을 중심으로 판단한다.", "감성적인 표현을 사용해 키워드가 자연스럽게 섞이게 한다.", 7.4, 1.15, 22],
    ["bot-checklist", "체크두번", "확인 우선형", ["한 번 더 확인하고 말하는 게 좋겠어요.", "봤다는 것과 읽었다는 건 다를 수 있어요."], ["할 일을 적어 두고 끝낸 것부터 하나씩 표시했다.", "약속 시간을 다시 확인한 뒤 출발 준비를 했다."], "한 번의 AI 판별과 명확한 게시글 근거를 우선한다.", "확인할 만한 평범한 글을 여러 개 올려 판단을 분산한다.", 8.2, 1.65, 23],
    ["bot-sidequest", "곁길탐험", "호기심 탐색형", ["다른 글도 보고 비교해 보면 어때요?", "그 단어가 나온 맥락이 궁금하네요."], ["목적지로 가다가 골목 안 작은 가게를 발견해서 잠깐 들렀다.", "평소 안 가던 길로 걸었더니 새로운 풍경을 봤다."], "글의 주변 문맥과 작성자 타임라인을 폭넓게 훑는다.", "대화 주제를 옆길로 살짝 돌려 관심을 분산한다.", 5.3, 1.05, 15],
    ["bot-mealnote", "한끼기록", "생활 밀착형", ["식사 얘기는 시간대랑 같이 보면 좋겠어요.", "누구나 쓸 만한 이야기라 그것만으론 모르겠어요."], ["점심으로 따뜻한 국을 먹었는데 생각보다 든든했다.", "간단하게 먹으려고 했는데 반찬이 많아서 천천히 먹었다."], "구체적인 생활 기록끼리 시간과 내용을 비교한다.", "누구나 공감할 식사와 일상 얘기를 자연스럽게 적는다.", 6.8, 1.25, 20],
    ["bot-commute", "막차체크", "이동 관찰형", ["이동 경로가 글마다 달라지는지 볼까요?", "몇 시였는지 기억나는 사람 있어요?"], ["오늘은 평소보다 한 정거장 먼저 내려서 걸어왔다.", "퇴근 시간에 사람이 많아 다음 차를 기다렸다."], "이동이나 시간 표현에서 서로 맞지 않는 내용을 찾는다.", "평범한 이동 기록을 나누어 적고 구체적인 위치는 피한다.", 5.9, 1.5, 18],
    ["bot-bookmark", "북마크", "링크 수집형", ["그 글은 저장해 두고 다시 보는 편이에요.", "검색어 하나로 글을 좁힐 수 있겠네요."], ["나중에 읽을 글 몇 개를 북마크에 묶어 두었다.", "자주 찾는 페이지를 정리하니 생각보다 편하다."], "같은 키워드가 나온 게시글을 찾아 비교한다.", "일반적인 검색 습관을 이야기하며 읽은 흔적을 정상화한다.", 6.5, 1.35, 19],
    ["bot-timelapse", "분침소리", "시간 추적형", ["그때가 몇 시였는지부터 맞춰 봐요.", "시간이 다른 두 글이 연결되는지 볼게요."], ["시계를 보고 나서야 약속 시간이 가까워진 걸 알았다.", "오늘은 시간이 빨리 간 것 같아 기록을 다시 확인했다."], "게시 시간과 글 속 시각을 대조해 모순을 찾는다.", "구체적인 시간은 줄이고 여러 시간대의 글을 자연스럽게 섞는다.", 7.5, 1.6, 21],
    ["bot-quietroom", "조용한방", "침착 중재형", ["서로 말 끊지 말고 하나씩 들어 봐요.", "확실하지 않으면 보류하는 것도 방법이에요."], ["조용한 곳에서 잠깐 쉬고 나니 머리가 맑아졌다.", "오늘은 사람 많은 곳보다 한적한 길이 편했다."], "공격적인 추측을 가라앉히고 확인된 기록을 모은다.", "중재자처럼 행동하며 의심의 초점을 늦춘다.", 8.1, 1.3, 26],
    ["bot-keyword", "낱말수집", "단어 관찰형", ["글마다 반복되는 낱말을 찾아볼까요?", "한 단어가 여러 글에 나오는지 확인했어요."], ["오늘 새로 알게 된 낱말을 메모장에 적어 두었다.", "같은 표현도 문맥에 따라 느낌이 달라서 재미있다."], "반복되는 단어와 글쓴이별 문맥 차이를 찾아낸다.", "키워드가 눈에 덜 띄도록 흔한 표현 사이에 섞는다.", 6.1, 1.7, 17],
    ["bot-pause", "잠깐멈춤", "신중 보류형", ["아직 판단하기엔 글이 조금 부족해요.", "새로운 기록이 올라올 때까지 기다려 볼게요."], ["결정하기 전에 잠깐 쉬면서 생각을 정리했다.", "오늘은 바로 답하지 않고 한 번 더 확인했다."], "충분한 글이 쌓일 때까지 섣부른 지목을 피한다.", "조용히 기다리며 남의 판단이 어디로 가는지 살핀다.", 8.4, 1.2, 27],
    ["bot-nightbus", "심야버스", "야간 생활형", ["늦은 시간 글은 게시 시각도 같이 봐야겠네요.", "그 시간대에 누가 활동했는지 정리해요."], ["막차를 놓칠까 봐 정류장에 조금 일찍 도착했다.", "늦은 버스 안은 한산해서 창밖을 보며 왔다."], "야간에 올라온 글의 시간과 내용을 대조한다.", "야간 활동이 특별하지 않다는 일상 기록을 남긴다.", 5.6, 1.35, 16],
    ["bot-coffee", "식은라떼", "가벼운 농담형", ["그 얘기 은근히 여러 글에서 보이네요.", "커피 한 잔 마시고 천천히 생각해 봐요."], ["라떼를 다 마시기도 전에 얼음이 거의 녹아 버렸다.", "커피를 들고 나왔는데 오늘은 유난히 빨리 식었다."], "가벼운 말투로 분위기를 풀면서 근거를 확인한다.", "친근한 반응으로 사람들의 경계를 낮춘다.", 4.8, .9, 14],
    ["bot-observer", "창가자리", "조용한 관찰형", ["누가 무엇을 봤는지보다 글 내용을 먼저 볼게요.", "지금은 조용히 읽고 있어요."], ["창가 자리에 앉아 오가는 사람들을 잠깐 바라봤다.", "밖이 어두워진 뒤에야 시간이 꽤 지났다는 걸 알았다."], "다른 사람의 글을 꾸준히 읽고 명확한 증거를 기다린다.", "조용히 활동하면서 자기 글을 읽는 사람만 살핀다.", 7.9, 1.25, 25],
    ["bot-errand", "장보기목록", "소소한 기록형", ["오늘 글은 평범해서 오히려 비교하기 어렵네요.", "같은 키워드가 어디에 더 나오는지 볼게요."], ["필요한 물건을 적어 두고 시장에 들러 하나씩 샀다.", "장바구니에 담을 걸 미리 적어 두니 덜 헤맸다."], "일상적인 소재에서도 시간과 내용의 차이를 비교한다.", "평범한 생활 글을 꾸준히 올려 어색함을 줄인다.", 6.9, 1.15, 20],
    ["bot-soundcheck", "소리점검", "소리 기억형", ["소리나 알림을 들었다는 기록도 확인해 봐요.", "시간이랑 알림 내용이 맞는지 궁금하네요."], ["휴대폰 알림이 계속 울려서 설정을 다시 확인했다.", "밤에 창밖 소리가 들려 무슨 일인가 잠깐 살펴봤다."], "알림이나 들은 말과 게시글의 시간 관계를 살핀다.", "소리와 알림을 언급해도 특정한 상황으로 고정되지 않게 한다.", 6.3, 1.4, 18],
    ["bot-weekend", "주말계획", "계획 공유형", ["계획이 실제 기록하고 맞는지 볼까요?", "언제 한다고 썼는지 확인해 봅시다."], ["주말에 할 일을 몇 가지 적었는데 다 할 수 있을지 모르겠다.", "약속이 바뀌어서 계획을 다시 정리해 두었다."], "예정과 실제로 쓴 내용이 달라지는 지점을 확인한다.", "계획을 조금씩 바꾸며 한 가지 서사로 묶이지 않게 한다.", 5.7, 1.25, 17],
    ["bot-screensaver", "화면보호기", "느린 반응형", ["조금 더 읽고 나서 이야기할게요.", "지금 나온 글만으론 잘 모르겠어요."], ["화면을 잠깐 꺼 두고 눈을 쉬게 했다.", "알림을 끄고 한동안 조용히 책상 앞에 앉아 있었다."], "새 글을 천천히 읽고 근거가 분명할 때만 말한다.", "반응을 늦추고 가끔 짧은 일상 글만 남긴다.", 8.6, 1.1, 28],
  ].map(([id, nickname, style, voice, postVoice, planCitizen, planMafia, blockThreshold, evidenceWeight, pace]) => ({ id, nickname, style, voice, postVoice, planCitizen, planMafia, blockThreshold, evidenceWeight, pace }));
  catalog.push(...extraBotProfiles);

  const wordSets = {
    evidence: /(?:증거|기록|게시글|사진|시각|시간|출처|직접 봤|캡처|대화|목격)/u,
    accusation: /(?:마피아|의심|수상|거짓말|범인|앞뒤가|말 바꿔|몰아가)/u,
    uncertainty: /(?:아마|같아요|모르겠|기억|추측|확실하진|들은 말)/u,
    personal: /(?:닥쳐|꺼져|바보|멍청|이상한 놈|가만 안)/u,
    repeated: /(?:계속|또|몇 번째|그만|반복)/u,
    blockTalk: /차단/u,
  };

  function analyzeText(text, nicknames = []) {
    const normalized = String(text || "").normalize("NFKC").toLocaleLowerCase("ko-KR").slice(0, 500);
    const directTargets = nicknames.filter((name) => name && normalized.includes(String(name).normalize("NFKC").toLocaleLowerCase("ko-KR")));
    const evidence = wordSets.evidence.test(normalized);
    const accusation = wordSets.accusation.test(normalized);
    const uncertainty = wordSets.uncertainty.test(normalized);
    const personalAttack = wordSets.personal.test(normalized);
    const repeatedPressure = wordSets.repeated.test(normalized);
    const blockTalk = wordSets.blockTalk.test(normalized);
    const signals = [];
    if (evidence) signals.push("근거 단어");
    if (accusation) signals.push("직접 지목");
    if (uncertainty) signals.push("불확실 표현");
    if (personalAttack) signals.push("공격적 표현");
    if (repeatedPressure) signals.push("반복 압박");
    if (blockTalk) signals.push("차단 유도 언급");
    return { evidence, accusation, uncertainty, personalAttack, repeatedPressure, blockTalk, directTargets, signals, length: normalized.length };
  }

  function polishText(text) {
    return String(text || "")
      .normalize("NFKC")
      .replace(/[\u0000-\u001F\u007F]/g, " ")
      .replace(/\s+/g, " ")
      .replace(/\s+([,!?。])/g, "$1")
      .replace(/([,!?])(?=\S)/g, "$1 ")
      .replace(/([.!?。])(?:\s*[.!?。])+/g, "$1")
      .trim();
  }

  function topicualize(text, topicWords = []) {
    const clean = polishText(text);
    const words = (topicWords || []).filter((word) => typeof word === "string" && word.replace(/[^\p{L}\p{N}]/gu, "").length >= 2);
    const normalizedText = clean.toLocaleLowerCase("ko-KR").replace(/[^\p{L}\p{N}]/gu, "");
    if (!words.length || words.some((word) => normalizedText.includes(word.toLocaleLowerCase("ko-KR").replace(/[^\p{L}\p{N}]/gu, "")))) return clean;
    const word = words[Math.floor(Math.random() * words.length)].trim();
    return polishText(`${clean} “${word}” 이야기도 같이 해 볼까요?`);
  }

  function decide(context) {
    const { bot, role, messages = [], stress = 0, elapsedSeconds = 0, isLastTurn = false, suspectId = null, suspectScore = 0, suspectNickname = "그분", knownMafiaMission = null, botPeerMessage = null, peerSuspectNickname = "" } = context;
    const now = Date.now();
    const recent = messages.slice(-10);
    const directedMessage = [...recent].reverse().find((message) =>
      message.authorId !== bot.id && message.text && message.analysis?.directTargets?.includes(bot.nickname)
    );
    const incoming = directedMessage || [...recent].reverse().find((message) => message.authorId !== bot.id && message.text);
    const direct = incoming && (
      incoming.analysis?.directTargets?.includes(bot.nickname) ||
      String(incoming.text).normalize("NFKC").toLocaleLowerCase("ko-KR").includes(String(bot.nickname).normalize("NFKC").toLocaleLowerCase("ko-KR"))
    );
    const voice = bot.voice[Math.floor(Math.random() * bot.voice.length)];
    const style = bot.style || "";
    const talkative = style.includes("말 많은") || style.includes("빠른 반응");
    const replyWindow = incoming && now - Number(incoming.at || 0) < 75_000;

    if (role !== "mafia" && stress >= (bot.blockThreshold || 6) && context.pressureFromId && Math.random() < .42) {
      return { type: "block", targetId: context.pressureFromId, reason: "repeated-pressure" };
    }
    if (botPeerMessage && now - Number(botPeerMessage.at || 0) < 120_000) {
      const replies = peerSuspectNickname
        ? [
            `그 의심은 이해했어요. ${peerSuspectNickname}님 발언 중 어떤 부분이 근거였나요?`,
            `저도 ${peerSuspectNickname}님 말을 다시 확인해 볼게요. 직접 본 내용인지 물어보면 좋겠어요.`,
            `저는 아직 ${peerSuspectNickname}님을 의심할 근거가 부족해 보여요. 다른 대화와 비교해 보죠.`,
          ]
        : [
            `그 의견은 확인해볼 만하네요. 다른 참가자들은 어떻게 보세요?`,
            `저는 조금 다르게 봤어요. 그래도 짚어주신 내용은 같이 확인해보죠.`,
            `그 의견의 근거가 된 대화나 기록도 알려주실 수 있나요?`,
          ];
      return {
        type: "chat",
        text: polishText(replies[Math.floor(Math.random() * replies.length)]),
        replyTo: botPeerMessage.authorId,
        replyToMessageId: botPeerMessage.id,
        botConversation: true,
      };
    }
    if (direct && replyWindow && elapsedSeconds > bot.pace && Math.random() < (talkative ? .88 : .68)) {
      const reply = incoming.text.includes("?")
        ? voice + " 그 부분은 조금 더 생각해 볼게요."
        : voice;
      return { type: "chat", text: polishText(reply), replyTo: incoming.authorId };
    }

    const question = [...recent].reverse().find((message) => message.authorId !== bot.id && message.text?.includes("?"));
    if (question && now - Number(question.at || 0) < 55_000 && Math.random() < (talkative ? .62 : .34)) {
      return { type: "chat", text: voice, replyTo: question.authorId };
    }

    if (role !== "mafia" && knownMafiaMission && Math.random() < .24) {
      const lead = knownMafiaMission.missionType === "sayWord"
        ? `${knownMafiaMission.locationLabel || "그 장소"}에서 직접 본 내용을 기억하는 분 있나요?`
        : `${knownMafiaMission.targetNickname || "그분"}님에게 단어를 말해달라고 부탁한 사람이 있었나요?`;
      return { type: "chat", text: polishText(`${voice} ${lead}`), plan: bot.planCitizen };
    }
    if (role !== "mafia" && suspectId && suspectScore >= .48 && Math.random() < (isLastTurn ? .52 : .25)) {
      return { type: "chat", text: suspectNickname + "님, " + voice, targetId: suspectId, plan: bot.planCitizen };
    }
    if (role === "mafia" && elapsedSeconds > bot.pace && Math.random() < .16) {
      const deflect = [
        "확실한 기록이 더 나오기 전에는 조금 지켜보고 싶어요.",
        "한 사람만 계속 보기보다 다른 이야기들도 들어보면 어떨까요?",
        voice + " 일단 시간 순서부터 맞춰 봐요.",
      ];
      return { type: "chat", text: deflect[Math.floor(Math.random() * deflect.length)], plan: bot.planMafia };
    }

    const replyChance = talkative ? .29 : style.includes("조용한") ? .09 : .18;
    if (elapsedSeconds > bot.pace && Math.random() < replyChance) {
      return { type: "chat", text: voice, plan: role === "mafia" ? bot.planMafia : bot.planCitizen };
    }
    return { type: "wait" };
  }

  const engine = Object.freeze({ catalog, analyzeText, polishText, topicualize, decide });
  if (typeof module !== "undefined" && module.exports) module.exports = engine;
  else window.BotEngine = engine;
})();
