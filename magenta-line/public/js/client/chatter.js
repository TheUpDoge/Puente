// Squad radio. Troopers call things out in the language you pick, with the meaning underneath,
// so a firefight doubles as a little listening practice. [said, how to read it] or just the words.
export const LANGS = { en: 'English', es: 'Español', pt: 'Português', fr: 'Français', de: 'Deutsch', it: 'Italiano', ja: '日本語' };
const TAG = { en: 'en-US', es: 'es-MX', pt: 'pt-BR', fr: 'fr-FR', de: 'de-DE', it: 'it-IT', ja: 'ja-JP' };
export const LINES = {
  grenade: { en: 'Grenade!', es: '¡Granada!', pt: 'Granada!', fr: 'Grenade !', de: 'Granate!', it: 'Granata!', ja: ['手榴弾！', 'Shuryūdan!'] },
  contact: { en: 'Enemies ahead!', es: '¡Enemigos al frente!', pt: 'Inimigos à frente!', fr: 'Ennemis devant !', de: 'Feinde voraus!', it: 'Nemici davanti!', ja: ['前方に敵！', 'Zenpō ni teki!'] },
  armour: { en: 'Armour coming!', es: '¡Viene un blindado!', pt: 'Vem um blindado!', fr: 'Un blindé arrive !', de: 'Panzer kommt!', it: 'Arriva un blindato!', ja: ['戦車が来る！', 'Sensha ga kuru!'] },
  down: { en: 'We lost one!', es: '¡Perdimos a uno!', pt: 'Perdemos um!', fr: 'On en a perdu un !', de: 'Wir haben einen verloren!', it: 'Ne abbiamo perso uno!', ja: ['一人やられた！', 'Hitori yarareta!'] },
  tower: { en: 'The tower is ours!', es: '¡La torre es nuestra!', pt: 'A torre é nossa!', fr: 'La tour est à nous !', de: 'Der Turm gehört uns!', it: 'La torre è nostra!', ja: ['塔を確保した！', 'Tō o kakuho shita!'] },
  lost: { en: 'They took a tower!', es: '¡Nos quitaron una torre!', pt: 'Perdemos uma torre!', fr: 'Ils ont pris une tour !', de: 'Sie haben einen Turm genommen!', it: 'Hanno preso una torre!', ja: ['塔を奪われた！', 'Tō o ubawareta!'] },
  follow: { en: 'Right behind you!', es: '¡Vamos contigo!', pt: 'Estamos contigo!', fr: 'On te suit !', de: 'Wir folgen dir!', it: 'Ti seguiamo!', ja: ['ついて行く！', 'Tsuite iku!'] },
  hold: { en: 'Holding here.', es: 'Aguantamos aquí.', pt: 'Ficamos aqui.', fr: 'On tient la position.', de: 'Wir halten die Stellung.', it: 'Teniamo la posizione.', ja: ['ここを守る。', 'Koko o mamoru.'] },
  attack: { en: 'Moving up!', es: '¡Avanzamos!', pt: 'Avançando!', fr: 'On avance !', de: 'Wir rücken vor!', it: 'Avanziamo!', ja: ['前進する！', 'Zenshin suru!'] },
  hurt: { en: 'I need help!', es: '¡Necesito ayuda!', pt: 'Preciso de ajuda!', fr: "J'ai besoin d'aide !", de: 'Ich brauche Hilfe!', it: 'Ho bisogno di aiuto!', ja: ['助けてくれ！', 'Tasukete kure!'] },
  ride: { en: 'Get in!', es: '¡Suban!', pt: 'Entrem!', fr: 'Montez !', de: 'Einsteigen!', it: 'Salite!', ja: ['乗って！', 'Notte!'] },
  win: { en: 'We did it!', es: '¡Lo logramos!', pt: 'Conseguimos!', fr: 'On a réussi !', de: 'Wir haben es geschafft!', it: "Ce l'abbiamo fatta!", ja: ['やった！', 'Yatta!'] },
};
/** What the squad says and what to print under it. */
export function line(key, lang) { const L = LINES[key], v = L[lang] ?? L.en, said = Array.isArray(v) ? v[0] : v; return { said, under: lang === 'en' ? '' : Array.isArray(v) ? `${v[1]} · ${L.en}` : L.en, tag: TAG[lang] || 'en-US' }; }
export function speak(l, vol) { const s = globalThis.speechSynthesis; if (!s) return; try { if (s.speaking) return; const u = new SpeechSynthesisUtterance(l.said); u.lang = l.tag; u.volume = vol; u.rate = 1.1; s.speak(u); } catch { /* no voices here */ } }
