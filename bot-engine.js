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
