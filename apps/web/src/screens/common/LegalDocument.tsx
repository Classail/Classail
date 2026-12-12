import styles from './legal.module.css';

/** Khung đọc chung cho Điều khoản sử dụng và Chính sách quyền riêng tư. */
export function LegalDocument({
  title,
  meta,
  intro,
  sections,
}: {
  title: string;
  meta: string;
  intro: string;
  sections: { title: string; body: string }[];
}) {
  return (
    <article className={styles.doc}>
      <header className={styles.head}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.meta}>{meta}</p>
        <p className={styles.intro}>{intro}</p>
      </header>
      {sections.map((s) => (
        <section key={s.title} className={styles.section}>
          <h2>{s.title}</h2>
          <p>{s.body}</p>
        </section>
      ))}
    </article>
  );
}
