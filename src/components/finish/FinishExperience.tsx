import Image from "next/image";
import type { CSSProperties } from "react";

import styles from "./FinishExperience.module.css";

type Props = {
  images: string[];
};

type OrbitStyle = CSSProperties & {
  "--orbit-delay": string;
  "--frame-width": string;
};

type ConfettiStyle = CSSProperties & {
  "--confetti-color": string;
  "--confetti-delay": string;
  "--confetti-drift": string;
  "--confetti-drift-back": string;
  "--confetti-duration": string;
  "--confetti-height": string;
  "--confetti-opacity": string;
  "--confetti-rotate-end": string;
  "--confetti-rotate-half": string;
  "--confetti-rotate-quarter": string;
  "--confetti-rotate-three-quarter": string;
  "--confetti-width": string;
  "--confetti-x": string;
};

const ORBIT_DURATION_SECONDS = 48;
const CONFETTI_COLORS = ["#64f2ff", "#ff7a1a", "#fbbf24", "#f472b6", "#e8f6fb"];

export function FinishExperience({ images }: Props) {
  const frameWidth = getFrameWidth(images.length);

  return (
    <main className={styles.stage}>
      <div className={styles.ambientGlow} aria-hidden="true" />
      <div className={styles.grid} aria-hidden="true" />
      <ConfettiLayer count={30} />
      <div className={styles.vignette} aria-hidden="true" />

      <header className={styles.telemetry}>
        <p>
          MEMORY ARCHIVE <span>{formatCount(images.length)} FRAMES</span>
        </p>
        <p>
          IBJ SYSTEM <span>FINAL SEQUENCE</span>
        </p>
      </header>

      <div className={styles.orbitSystem} aria-label="ハッカソンの思い出">
        <div className={styles.outerRail} aria-hidden="true" />
        <div className={styles.innerRail} aria-hidden="true" />

        {images.map((src, index) => {
          const phase = images.length > 0 ? index / images.length : 0;
          const orbitStyle: OrbitStyle = {
            "--orbit-delay": `${-ORBIT_DURATION_SECONDS * phase}s`,
            "--frame-width": frameWidth,
            offsetDistance: `${phase * 100}%`,
          };

          return (
            <figure
              className={styles.filmFrame}
              style={orbitStyle}
              key={src}
            >
              <div className={styles.filmBody}>
                <div className={styles.photoWell}>
                  <Image
                    src={src}
                    alt={`IBJ HACKATHONの思い出 ${index + 1}`}
                    fill
                    priority={index < 3}
                    sizes="(max-width: 640px) 42vw, 18vw"
                    className={styles.photo}
                  />
                  <span className={styles.exposure} aria-hidden="true" />
                </div>
                <figcaption className={styles.frameLabel}>
                  <span>FRAME {formatCount(index + 1)}</span>
                  <span>IBJ / 2026</span>
                </figcaption>
              </div>
            </figure>
          );
        })}
      </div>

      <section className={styles.logoAssembly} aria-label="2026 IBJ HACKATHON">
        <span className={styles.cornerTopLeft} aria-hidden="true" />
        <span className={styles.cornerTopRight} aria-hidden="true" />
        <span className={styles.cornerBottomLeft} aria-hidden="true" />
        <span className={styles.cornerBottomRight} aria-hidden="true" />

        <div className={styles.yearLine}>
          <span aria-hidden="true" />
          <p>2026</p>
          <span aria-hidden="true" />
        </div>
        <p className={styles.ibj} aria-label="IBJ">
          <span aria-hidden="true">I</span>
          <span className={styles.ibjRest} aria-hidden="true">
            BJ
          </span>
        </p>
        <p className={styles.hackathon}>HACKATHON</p>
        <div className={styles.logoFooter}>
          <i aria-hidden="true" />
          <div className={styles.celebrationCopy}>
            <p>WELL DONE, EVERYONE!</p>
            <span>BUILD / REMEMBER / ADVANCE</span>
          </div>
          <i aria-hidden="true" />
        </div>
      </section>

      <ConfettiLayer count={14} startIndex={30} front />

      {images.length === 0 && (
        <p className={styles.emptyState}>ARCHIVE STANDBY</p>
      )}

      <footer className={styles.statusLine}>
        <span>FINAL MOMENT</span>
        <i aria-hidden="true" />
        <span>TOKYO / 2026</span>
      </footer>
    </main>
  );
}

function formatCount(value: number) {
  return String(value).padStart(2, "0");
}

function getFrameWidth(count: number) {
  if (count <= 4) return "clamp(9rem, 18vw, 19rem)";
  if (count <= 8) return "clamp(8rem, 14vw, 15rem)";
  return "clamp(6.5rem, 10vw, 11rem)";
}

function ConfettiLayer({
  count,
  startIndex = 0,
  front = false,
}: {
  count: number;
  startIndex?: number;
  front?: boolean;
}) {
  return (
    <div
      className={front ? styles.confettiFront : styles.confettiBack}
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, index) => {
        const particleIndex = startIndex + index;
        return (
          <i
            className={styles.confettiPiece}
            style={getConfettiStyle(particleIndex, front)}
            key={particleIndex}
          />
        );
      })}
    </div>
  );
}

function getConfettiStyle(index: number, front: boolean): ConfettiStyle {
  const rotation = 420 + ((index * 97) % 520);
  const drift = -9 + ((index * 23) % 19);

  return {
    "--confetti-color": CONFETTI_COLORS[index % CONFETTI_COLORS.length],
    "--confetti-delay": `${-((index * 7.3) % 24)}s`,
    "--confetti-drift": `${drift}vw`,
    "--confetti-drift-back": `${drift * -0.55}vw`,
    "--confetti-duration": `${17 + ((index * 5) % 11)}s`,
    "--confetti-height": `${10 + ((index * 7) % 13)}px`,
    "--confetti-opacity": `${front ? 0.62 + (index % 3) * 0.08 : 0.28 + (index % 4) * 0.07}`,
    "--confetti-rotate-end": `${rotation}deg`,
    "--confetti-rotate-half": `${rotation * 0.5}deg`,
    "--confetti-rotate-quarter": `${rotation * 0.25}deg`,
    "--confetti-rotate-three-quarter": `${rotation * 0.75}deg`,
    "--confetti-width": `${4 + ((index * 3) % 7)}px`,
    "--confetti-x": `${2 + ((index * 37) % 97)}%`,
  };
}
