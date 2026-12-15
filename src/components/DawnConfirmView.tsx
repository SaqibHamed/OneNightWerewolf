import { Sun } from 'lucide-react';
import { useEffect } from 'react';
import { UI_COPY } from '../data/gameData';
import { Language } from '../types/game';
import { audioEngine } from '../utils/audioEngine';
import { tr } from '../utils/i18n';

interface DawnConfirmViewProps {
  lang: Language;
  soundEnabled: boolean;
  onConfirmStartDay: () => void;
}

export function DawnConfirmView({
  lang,
  soundEnabled,
  onConfirmStartDay,
}: DawnConfirmViewProps) {
  const copy = UI_COPY[lang];

  useEffect(() => {
    const timer = window.setTimeout(() => {
      audioEngine.speak(
        tr(lang, {
          de: 'Der Morgen graut. Alle Spieler öffnen jetzt ihre Augen!',
          en: 'Dawn breaks over the village. Everyone, open your eyes now!',
          fr: 'L’aube se lève sur le village. Tous les joueurs ouvrent les yeux !',
          ja: '夜が明けました。全員目を開けてください！',
          it: 'Sorge l’alba sul villaggio. Tutti i giocatori aprano gli occhi!',
          es: 'Amanece en la aldea. ¡Todos los jugadores abran los ojos ahora!',
        }),
        lang,
        soundEnabled
      );
    }, 2400);

    return () => {
      window.clearTimeout(timer);
      audioEngine.stopSpeech();
    };
  }, [lang, soundEnabled]);

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
      <div className="pixel-box pixel-box-gold p-9 text-center sm:p-14 lg:p-20">
        <div className="pixel-box pixel-box-gold mx-auto flex h-28 w-28 items-center justify-center sm:h-32 sm:w-32">
          <Sun className="h-14 w-14 text-[#D6B26E] sm:h-16 sm:w-16" aria-hidden="true" />
        </div>

        <h1 className="mt-8 font-display text-4xl leading-tight text-[#F3EFE6] sm:text-5xl lg:text-6xl">
          {copy.dawnTitle}
        </h1>

        <p className="mx-auto mt-5 max-w-3xl text-2xl font-medium leading-relaxed text-[#F3EFE6] sm:text-3xl">
          {copy.dawnSub}
        </p>

        <p className="mx-auto mt-4 max-w-2xl text-xl leading-relaxed text-[#B6C0D2] sm:text-2xl">
          {tr(lang, {
            de: 'Niemand darf jetzt Karten ansehen — auch nicht die eigene.',
            en: 'No one may view any card — not even their own.',
            fr: 'Personne ne peut regarder de carte — pas même la sienne.',
            ja: '誰もカードを見ないでください — 自分のカードも含めて禁止です。',
            it: 'Nessuno può guardare alcuna carta — nemmeno la propria.',
            es: 'Nadie puede mirar ninguna carta — ni siquiera la propia.',
          })}
        </p>

        <div className="mt-10 flex justify-center">
          <button
            type="button"
            onClick={() => {
              audioEngine.unlock();
              audioEngine.stopRooster();
              audioEngine.stopSpeech();
              onConfirmStartDay();
            }}
            className="pixel-btn pixel-btn-gold inline-flex min-h-[72px] items-center justify-center gap-3.5 px-12 py-5 font-display text-xl font-bold sm:text-2xl whitespace-nowrap"
          >
            <Sun className="h-7 w-7" aria-hidden="true" />
            <span>{copy.btnStartDay}</span>
          </button>
        </div>
      </div>
    </main>
  );
}
