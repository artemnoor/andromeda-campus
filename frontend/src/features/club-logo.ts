const cutouts: Record<string, string> = {
  "art-factory-bmstu": "art-factory-bmstu.svg",
  "bauman-active-sports": "bauman-active-sports.svg",
  "bauman-esports": "bauman-esports.svg",
  "bauman-tourism-club": "bauman-tourism-club.svg",
  "estiem-moscow": "estiem-moscow.svg",
  "formula-student-bmstu": "formula-student-bmstu.svg",
  "humor-department": "humor-department.svg",
  "its-gamedev": "its-gamedev.svg",
  "kaluga-student-club": "kaluga-student-club.svg",
  "kvizon-bmstu": "kvizon-bmstu.svg",
  "legion-dance-family": "legion-dance-family.svg",
  "media-bmstu": "media-bmstu.svg",
  "vector-history-club": "vector-history-club.svg",
  "volunteer-center": "volunteer-center.svg",
  "youth-engineering-center": "youth-engineering-center.svg",
  "youth-robotics-center": "youth-robotics-center.svg",
  "youth-space-center": "youth-space-center.svg",
  "bauman-business-club": "bauman-business-club.webp",
  "bauman-negotiation-club": "bauman-negotiation-club.webp",
  "football-league": "football-league.webp",
  "green-bmstu": "green-bmstu.webp",
  "kinoshki": "kinoshki.webp",
};

export function clubLogoSource(slug: string, logo: string | null | undefined) {
  if (logo === null) return null;
  const cutout = Object.hasOwn(cutouts, slug) ? cutouts[slug] : undefined;
  return cutout ? `/assets/club-marquee/${cutout}` : logo;
}
