//=============================================================================
// iOSAudioFix.js
//=============================================================================
/*:
 * @plugindesc iOS/iPadOS Safari에서 소리가 나지 않는 문제를 고칩니다.
 *
 * @help
 * - 첫 터치/클릭/키 입력 때 AudioContext를 resume 하고 무음 버퍼를 재생해
 *   오디오 잠금을 해제합니다. (iOS는 touchend/click 같은 제스처에서만 허용)
 * - 무음(벨소리) 스위치가 켜져 있어도 들리도록 audioSession을
 *   'playback'으로 설정하고, 구형 iOS용으로 무음 <audio>를 함께 재생합니다.
 * - 앱 전환·전화 등으로 'interrupted'/'suspended' 상태가 되면 다시 resume 합니다.
 * - Safari/iOS/iPadOS에서는 항상 .m4a 파일을 사용합니다.
 */
(function() {
    'use strict';

    var ua = navigator.userAgent || '';
    var isIOS = /iPad|iPhone|iPod/.test(ua) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var isSafari = /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(ua);
    var isApple = isIOS || isSafari;

    // Safari(특히 iPadOS 데스크톱 모드)는 ogg 재생이 불안정하므로 m4a 사용
    var _audioFileExt = AudioManager.audioFileExt;
    AudioManager.audioFileExt = function() {
        if (isApple && WebAudio.canPlayM4a()) {
            return '.m4a';
        }
        return _audioFileExt.call(this);
    };

    // iPadOS 데스크톱 UA도 모바일로 취급 (백그라운드 시 음소거 등)
    var _isMobileDevice = Utils.isMobileDevice;
    Utils.isMobileDevice = function() {
        return isIOS || _isMobileDevice.call(this);
    };

    // iOS 16.4+ : 무음 스위치를 무시하고 미디어 재생으로 취급
    function setPlaybackSession() {
        try {
            if (navigator.audioSession && navigator.audioSession.type !== 'playback') {
                navigator.audioSession.type = 'playback';
            }
        } catch (e) {}
    }
    setPlaybackSession();

    // 구형 iOS용: HTML5 오디오를 재생하면 오디오 세션이 playback으로 바뀜
    var silentAudio = null;
    function makeSilentWav() {
        var sampleRate = 8000, samples = 800;
        var buffer = new ArrayBuffer(44 + samples);
        var v = new DataView(buffer);
        function str(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
        str(0, 'RIFF'); v.setUint32(4, 36 + samples, true); str(8, 'WAVE');
        str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
        v.setUint16(22, 1, true); v.setUint32(24, sampleRate, true);
        v.setUint32(28, sampleRate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
        str(36, 'data'); v.setUint32(40, samples, true);
        for (var i = 0; i < samples; i++) v.setUint8(44 + i, 128);
        var bytes = new Uint8Array(buffer), bin = '';
        for (var j = 0; j < bytes.length; j++) bin += String.fromCharCode(bytes[j]);
        return 'data:audio/wav;base64,' + btoa(bin);
    }
    function playSilentAudio() {
        if (!isIOS || navigator.audioSession) return;
        try {
            if (!silentAudio) {
                silentAudio = document.createElement('audio');
                silentAudio.setAttribute('playsinline', '');
                silentAudio.setAttribute('webkit-playsinline', '');
                silentAudio.loop = true;
                silentAudio.preload = 'auto';
                silentAudio.src = makeSilentWav();
            }
            var p = silentAudio.play();
            if (p && p.catch) p.catch(function() {});
        } catch (e) {}
    }

    function resumeContext() {
        var ctx = WebAudio._context;
        if (!ctx) return;
        setPlaybackSession();
        if (ctx.state !== 'running' && ctx.resume) {
            try {
                var p = ctx.resume();
                if (p && p.catch) p.catch(function() {});
            } catch (e) {}
        }
    }

    function unlock() {
        var ctx = WebAudio._context;
        if (!ctx) return;
        resumeContext();
        playSilentAudio();
        try {
            var source = ctx.createBufferSource();
            source.buffer = ctx.createBuffer(1, 1, 22050);
            source.connect(ctx.destination);
            source.start(0);
        } catch (e) {}
        WebAudio._unlocked = true;
    }

    // iOS는 touchstart가 아닌 touchend/click에서만 오디오 시작을 허용
    var gestureEvents = ['touchend', 'click', 'mousedown', 'keydown', 'pointerup', 'touchstart'];
    gestureEvents.forEach(function(type) {
        document.addEventListener(type, unlock, true);
    });

    // 앱 전환/전화 후 복귀 시 재개
    document.addEventListener('visibilitychange', function() {
        if (document.visibilityState === 'visible') resumeContext();
    });
    window.addEventListener('pageshow', resumeContext);
    window.addEventListener('focus', resumeContext);

    // 컨텍스트 생성 직후 상태 변화 감시
    var _createContext = WebAudio._createContext;
    WebAudio._createContext = function() {
        _createContext.call(this);
        var ctx = this._context;
        if (ctx && 'onstatechange' in ctx) {
            ctx.onstatechange = function() {
                if (ctx.state === 'interrupted' && document.visibilityState === 'visible') {
                    resumeContext();
                }
            };
        }
    };

    // 기존 touchstart 잠금 해제는 resume 없이 _unlocked만 세팅하므로 보강
    WebAudio._onTouchStart = function() {
        unlock();
    };
})();
