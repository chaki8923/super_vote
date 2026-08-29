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

const ORBIT_DURATION_SECONDS = 48;

export function FinishExperience({ images }: Props) {
  const frameWidth = getFrameWidth(images.length);

  return (
    <main className={styles.stage}>
      <div className={styles.ambientGlow} aria-hidden="true" />
      <div className={styles.grid} aria-hidden="true" />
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
          <span>BUILD / REMEMBER / ADVANCE</span>
          <i aria-hidden="true" />
        </div>
      </section>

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
