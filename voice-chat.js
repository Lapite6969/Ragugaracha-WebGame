"use strict";

(() => {
  const peers = new Map();
  const enabledPeers = new Set();
  let roomId = "";
  let playerId = "";
  let memberIds = [];
  let gameActive = false;
  let joinedKey = "";
  let localStream = null;
  let microphoneEnabled = false;
  let pendingToggle = false;
  let toggleVersion = 0;
  let volume = 1;

  function status(message, kind = "") {
    window.dispatchEvent(new CustomEvent("voice:status", {
      detail: { enabled: microphoneEnabled, pending: pendingToggle, message, kind },
    }));
  }

  function send(type, payload = {}) {
    return Boolean(window.OnlineGame?.send(type, payload));
  }

  function closePeer(id) {
    const peer = peers.get(id);
    if (!peer) return;
    peers.delete(id);
    try { peer.pc.close(); } catch { /* already closed */ }
    peer.audio.srcObject = null;
    peer.audio.remove();
  }

  function closeAllPeers() {
    for (const id of [...peers.keys()]) closePeer(id);
    enabledPeers.clear();
  }

  function localAudioTrack() {
    return localStream?.getAudioTracks().find((track) => track.readyState === "live") || null;
  }

  function sendSignal(id, signal) {
    if (!gameActive || !send("voice.signal", { targetId: id, signal })) {
      status("음성 연결을 보낼 수 없습니다. 연결 상태를 확인하세요.", "error");
      return false;
    }
    return true;
  }

  function flushLocalCandidates(id, peer) {
    peer.localDescriptionSent = true;
    for (const candidate of peer.localCandidates.splice(0)) {
      sendSignal(id, { type: "candidate", candidate });
    }
  }

  function ensurePeer(id) {
    if (!id || id === playerId || peers.has(id) || !window.RTCPeerConnection) return peers.get(id) || null;
    const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    const audio = document.createElement("audio");
    audio.autoplay = true;
    audio.playsInline = true;
    audio.setAttribute("aria-hidden", "true");
    audio.className = "voice-remote-audio";
    audio.volume = volume;
    document.body.append(audio);
    const peer = {
      pc,
      audio,
      sender: null,
      localCandidates: [],
      remoteCandidates: [],
      localDescriptionSent: false,
      makingOffer: false,
    };
    peers.set(id, peer);
    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      const candidate = event.candidate.toJSON();
      if (peer.localDescriptionSent) sendSignal(id, { type: "candidate", candidate });
      else peer.localCandidates.push(candidate);
    };
    pc.ontrack = (event) => {
      const stream = event.streams?.[0] || new MediaStream([event.track]);
      audio.srcObject = stream;
      audio.play().catch(() => status("음성 재생을 허용해 주세요.", "error"));
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") {
        closePeer(id);
        status("음성 연결에 실패했습니다. 네트워크를 확인하세요.", "error");
      }
    };
    return peer;
  }

  // 보내는 길은 하나만 쓴다. 거는 쪽이 만들고, 받는 쪽은 상대가 만든 길로 자기 목소리도 보낸다.
  // 받는 쪽이 길을 따로 만들면 그쪽 목소리가 상대에게 가지 않는다.
  function useTransceiver(peer, transceiver) {
    transceiver.direction = "sendrecv";
    peer.sender = transceiver.sender;
    return peer.sender.replaceTrack(microphoneEnabled ? localAudioTrack() : null).catch(() => {});
  }

  async function createOffer(id) {
    const peer = ensurePeer(id);
    if (!peer || peer.makingOffer || peer.pc.localDescription) return;
    peer.makingOffer = true;
    try {
      if (!peer.sender) await useTransceiver(peer, peer.pc.addTransceiver("audio", { direction: "sendrecv" }));
      await peer.pc.setLocalDescription(await peer.pc.createOffer());
      if (!sendSignal(id, peer.pc.localDescription.toJSON())) return;
      flushLocalCandidates(id, peer);
    } catch {
      status("음성 연결을 시작하지 못했습니다.", "error");
    } finally {
      peer.makingOffer = false;
    }
  }

  async function flushRemoteCandidates(peer) {
    if (!peer.pc.remoteDescription) return;
    for (const candidate of peer.remoteCandidates.splice(0)) {
      try { await peer.pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch { /* stale candidate */ }
    }
  }

  async function receiveSignal(message) {
    const id = String(message.fromId || "");
    const signal = message.signal;
    if (!gameActive || !id || id === playerId || !signal) return;
    const peer = ensurePeer(id);
    if (!peer) return;
    try {
      if (signal.type === "candidate") {
        const candidate = signal.candidate || signal;
        if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(new RTCIceCandidate(candidate));
        else peer.remoteCandidates.push(candidate);
        return;
      }
      if (signal.type === "offer") {
        if (peer.pc.signalingState === "have-local-offer") await peer.pc.setLocalDescription({ type: "rollback" });
        await peer.pc.setRemoteDescription(new RTCSessionDescription(signal));
        await useTransceiver(peer, peer.pc.getTransceivers().find((transceiver) => transceiver.mid !== null));
        await flushRemoteCandidates(peer);
        await peer.pc.setLocalDescription(await peer.pc.createAnswer());
        if (!sendSignal(id, peer.pc.localDescription.toJSON())) return;
        flushLocalCandidates(id, peer);
      } else if (signal.type === "answer") {
        if (peer.pc.signalingState !== "have-local-offer") return;
        await peer.pc.setRemoteDescription(new RTCSessionDescription(signal));
        await flushRemoteCandidates(peer);
      }
    } catch {
      status("음성 연결을 처리하지 못했습니다.", "error");
    }
  }

  function receivePeers(message) {
    if (message.roomId !== roomId) return;
    enabledPeers.clear();
    for (const id of Array.isArray(message.playerIds) ? message.playerIds : []) {
      if (typeof id !== "string" || id === playerId || !memberIds.includes(id)) continue;
      enabledPeers.add(id);
      ensurePeer(id);
      if (playerId.localeCompare(id) < 0) void createOffer(id);
    }
    for (const id of [...peers.keys()]) {
      if (!memberIds.includes(id) || (!microphoneEnabled && !enabledPeers.has(id))) closePeer(id);
    }
  }

  function receivePeerState(message) {
    const id = String(message.playerId || "");
    if (!id || id === playerId || !memberIds.includes(id)) return;
    if (message.enabled) {
      enabledPeers.add(id);
      ensurePeer(id);
      if (playerId.localeCompare(id) < 0) void createOffer(id);
    } else {
      enabledPeers.delete(id);
      if (!microphoneEnabled) closePeer(id);
    }
  }

  function receivePeerLeft(message) {
    const id = String(message.playerId || "");
    if (!id || id === playerId) return;
    enabledPeers.delete(id);
    closePeer(id);
  }

  function onVoiceMessage(event) {
    const message = event.detail;
    if (!message || (message.roomId && message.roomId !== roomId)) return;
    if (message.type === "voice.peers") receivePeers(message);
    else if (message.type === "voice.peer") receivePeerState(message);
    else if (message.type === "voice.left") receivePeerLeft(message);
    else if (message.type === "voice.signal") void receiveSignal(message);
    else if (message.type === "voice.off") disable();
  }

  function updateRoom(room, game, selfId) {
    const nextRoomId = String(room?.id || "");
    const nextPlayerId = String(selfId || "");
    const nextGameActive = Boolean(nextRoomId && nextPlayerId && game && !game.ended);
    const nextMembers = (Array.isArray(room?.members) ? room.members : [])
      .filter((member) => member && !member.isBot && member.connected !== false && member.id !== nextPlayerId)
      .map((member) => String(member.id));
    if ((roomId && roomId !== nextRoomId) || (gameActive && !nextGameActive)) disable();
    if (roomId !== nextRoomId || playerId !== nextPlayerId) {
      closeAllPeers();
      joinedKey = "";
    }
    roomId = nextRoomId;
    playerId = nextPlayerId;
    memberIds = nextMembers;
    gameActive = nextGameActive;
    if (!gameActive) {
      status("게임 중에 마이크를 켤 수 있습니다.");
      return;
    }
    if (!window.OnlineGame?.connected) return;
    const key = `${roomId}:${game.startedAt || "live"}:${memberIds.slice().sort().join(",")}`;
    if (joinedKey !== key) {
      joinedKey = key;
      send("voice.join");
    }
  }

  async function enable() {
    if (pendingToggle) return false;
    if (!gameActive || !window.OnlineGame?.connected) {
      status("온라인 게임이 연결된 뒤 마이크를 켜세요.", "error");
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      status("이 브라우저에서는 마이크를 사용할 수 없습니다.", "error");
      return false;
    }
    if (!window.RTCPeerConnection) {
      status("이 브라우저에서는 음성 연결을 사용할 수 없습니다.", "error");
      return false;
    }
    const attempt = ++toggleVersion;
    pendingToggle = true;
    let acquiredStream = null;
    let resultMessage = "마이크를 켜지 못했습니다.";
    let resultKind = "error";
    status("마이크 권한을 확인하고 있습니다.");
    try {
      acquiredStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      if (attempt !== toggleVersion || !gameActive) {
        for (const track of acquiredStream.getTracks()) track.stop();
        return false;
      }
      localStream = acquiredStream;
      microphoneEnabled = true;
      for (const peer of peers.values()) await peer.sender?.replaceTrack(localAudioTrack());
      if (!send("voice.state", { enabled: true })) throw new Error("connection");
      resultMessage = "마이크 켜짐 · 음성 채팅 연결 중";
      resultKind = "";
      status(resultMessage);
      for (const id of memberIds) {
        if (playerId.localeCompare(id) < 0) void createOffer(id);
      }
      return true;
    } catch (error) {
      for (const track of acquiredStream?.getTracks() || []) track.stop();
      if (attempt === toggleVersion) {
        localStream = null;
        microphoneEnabled = false;
        const message = error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError"
          ? "마이크 권한을 허용해 주세요."
          : error?.name === "NotFoundError" ? "연결된 마이크를 찾을 수 없습니다." : "마이크를 켜지 못했습니다.";
        resultMessage = message;
        status(message, "error");
      }
      return false;
    } finally {
      if (attempt === toggleVersion) {
        pendingToggle = false;
        status(resultMessage, resultKind);
      }
    }
  }

  function disable() {
    toggleVersion += 1;
    pendingToggle = false;
    if (microphoneEnabled) send("voice.state", { enabled: false });
    microphoneEnabled = false;
    for (const track of localStream?.getTracks() || []) track.stop();
    localStream = null;
    for (const [id, peer] of peers) {
      peer.sender?.replaceTrack(null).catch(() => {});
      if (!enabledPeers.has(id)) closePeer(id);
    }
    status("마이크 꺼짐");
  }

  function setVolume(value) {
    volume = Math.max(0, Math.min(1, Number(value) || 0));
    for (const peer of peers.values()) peer.audio.volume = volume;
  }

  async function toggle() {
    return microphoneEnabled ? (disable(), true) : enable();
  }

  window.addEventListener("online:voice", onVoiceMessage);
  // 끊겼다는 글은 다시 연결되면 지운다.
  let lost = false;
  window.addEventListener("online:status", (event) => {
    if (event.detail?.connected) {
      if (lost) status("마이크 꺼짐");
      lost = false;
    } else {
      lost = true;
      joinedKey = "";
      if (microphoneEnabled) disable();
      closeAllPeers();
      status("온라인 연결이 끊겼습니다.", "error");
    }
  });
  window.addEventListener("voice:status", (event) => {
    const button = document.getElementById("chatMicToggle");
    const label = document.getElementById("chatVoiceStatus");
    if (button) {
      button.textContent = event.detail?.pending ? "마이크 준비 중" : event.detail?.enabled ? "마이크 끄기" : "마이크 켜기";
      button.setAttribute("aria-pressed", String(Boolean(event.detail?.enabled)));
      button.classList.toggle("is-on", Boolean(event.detail?.enabled));
      button.classList.toggle("is-error", event.detail?.kind === "error");
      button.disabled = Boolean(event.detail?.pending);
    }
    if (label) {
      // 켜짐·꺼짐은 버튼에 이미 보이므로 문제가 생겼을 때만 이유를 알려 준다.
      const failed = event.detail?.kind === "error";
      label.textContent = failed ? event.detail.message : "";
      label.classList.toggle("hidden", !failed);
    }
  });

  window.VoiceChat = Object.freeze({ enable, disable, toggle, updateRoom, setVolume, get enabled() { return microphoneEnabled; }, get live() { return microphoneEnabled || enabledPeers.size > 0; } });
})();
