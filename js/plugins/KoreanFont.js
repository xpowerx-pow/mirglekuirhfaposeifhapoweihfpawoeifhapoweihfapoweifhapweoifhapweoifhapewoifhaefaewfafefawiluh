//=============================================================================
// KoreanFont.js
//=============================================================================
/*:
 * @plugindesc 한국어 번역용 글꼴 설정 (기본 일본어 글꼴에는 한글이 없음)
 *
 * @param Font Face
 * @desc 사용할 글꼴 목록 (CSS font-family 형식)
 * @default "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", "Nanum Gothic", Dotum, AppleGothic, sans-serif
 */
(function() {
    'use strict';
    var params = PluginManager.parameters('KoreanFont');
    var fontFace = String(params['Font Face'] ||
        '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", "Nanum Gothic", Dotum, AppleGothic, sans-serif');

    Window_Base.prototype.standardFontFace = function() {
        return fontFace;
    };

    // 타이틀, 데미지 숫자 등 Bitmap 기본 글꼴('GameFont')도 한글 글꼴로
    var _makeFontNameText = Bitmap.prototype._makeFontNameText;
    Bitmap.prototype._makeFontNameText = function() {
        if (this.fontFace === 'GameFont') {
            return (this.fontItalic ? 'Italic ' : '') + this.fontSize + 'px ' + fontFace;
        }
        return _makeFontNameText.call(this);
    };
})();
