import type { CastMember, EpisodeItem, SeasonData } from '@/types/nextmax';

export const CAST_BY_TITLE_KEY: Record<string, CastMember[]> = {
  'movie:1003596': [
    {
      id: 3223,
      name: 'Robert Downey Jr.',
      character: 'Victor von Doom / Doctor Doom',
      profilePath: '/assets/media/cast/5qHNjhtjMD4YWH3UP0rm4tKwxCL.jpg',
    },
    {
      id: 16828,
      name: 'Chris Evans',
      character: 'Steve Rogers',
      profilePath: '/assets/media/cast/3bOGNsHlrswhyW79uvIHH1V43JI.jpg',
    },
    {
      id: 74568,
      name: 'Chris Hemsworth',
      character: 'Thor',
      profilePath: '/assets/media/cast/piQGdoIQOF3C1EI5cbYZLAW1gfj.jpg',
    },
    {
      id: 1253360,
      name: 'Pedro Pascal',
      character: 'Reed Richards / Mister Fantastic',
      profilePath: '/assets/media/cast/oKcMbVn0NJTNzQt0ClKKvVXkm60.jpg',
    },
    {
      id: 22226,
      name: 'Paul Rudd',
      character: 'Scott Lang / Ant-Man',
      profilePath: '/assets/media/cast/6jtwNOLKy0LdsRAKwZqgYMAfd5n.jpg',
    },
    {
      id: 53650,
      name: 'Anthony Mackie',
      character: 'Sam Wilson / Captain America',
      profilePath: '/assets/media/cast/vecvTm7SimizluJkyIwBxeLbvRm.jpg',
    },
    {
      id: 1373737,
      name: 'Florence Pugh',
      character: 'Yelena Belova',
      profilePath: '/assets/media/cast/qqDsryavx9rwSMhDAxW6OC7oNQg.jpg',
    },
    {
      id: 556356,
      name: 'Vanessa Kirby',
      character: 'Sue Storm / Invisible Woman',
      profilePath: '/assets/media/cast/a8a9U00KL2JJkkekzhNnueIGKKF.jpg',
    },
    {
      id: 19392,
      name: 'Ebon Moss-Bachrach',
      character: 'Ben Grimm / The Thing',
      profilePath: '/assets/media/cast/xD8GVNayMpiTZxLfahy2DseYcQq.jpg',
    },
    {
      id: 1090606,
      name: 'Wyatt Russell',
      character: 'John Walker',
      profilePath: '/assets/media/cast/zIldBzXdBWskPZB7x35G2hYEVDo.jpg',
    },
    {
      id: 38673,
      name: 'Channing Tatum',
      character: 'Gambit',
      profilePath: '/assets/media/cast/4TpgnS6l8YUXSne9Av9nda6mjxY.jpg',
    },
    {
      id: 1489211,
      name: 'Simu Liu',
      character: 'Shaun / Shang-Chi',
      profilePath: '/assets/media/cast/cCx2OghLj9KN73oyRZe92i2p3Ih.jpg',
    },
  ],
  'tv:2734': [
    {
      id: 41664,
      name: 'Mariska Hargitay',
      character: 'Olivia Benson',
      profilePath: '/assets/media/cast/7tULgPSy5hksTi7mBF9uOnrrzHX.jpg',
    },
    {
      id: 55538,
      name: 'Ice-T',
      character: "Odafin 'Fin' Tutuola",
      profilePath: '/assets/media/cast/96TdPckI16ggfHcPrSFf6bHYLLe.jpg',
    },
    {
      id: 118595,
      name: 'Kelli Giddish',
      character: 'Amanda Rollins',
      profilePath: '/assets/media/cast/3zcqEyAguRhYofePyJehWm19uUX.jpg',
    },
    {
      id: 1230843,
      name: 'Peter Scanavino',
      character: "Dominick 'Sonny' Carisi Jr.",
      profilePath: '/assets/media/cast/kQzX89Ar4rEC1wwHcuDMr0YxUve.jpg',
    },
    {
      id: 2158802,
      name: 'Aimé Donna Kelly',
      character: 'Renee Curry',
      profilePath: '/assets/media/cast/jVf2XzJeFbzEopz5LGS3yIRPUoP.jpg',
    },
    {
      id: 1528661,
      name: 'Kevin Kane',
      character: 'Terry Bruno',
      profilePath: '/assets/media/cast/e0yDVCropmYrjJxHaVX0gxCiYiL.jpg',
    },
    {
      id: 1859891,
      name: 'Corey Cott',
      character: 'Jake Griffin',
      profilePath: '/assets/media/cast/308ot27uQ7tSCJCPYgZR0L5XApe.jpg',
    },
  ],
  'movie:1170608': [
    { id: 1190668, name: 'Timothée Chalamet', character: 'Paul Atreides', profilePath: null },
    { id: 505710, name: 'Zendaya', character: 'Chani', profilePath: null },
    { id: 1373737, name: 'Florence Pugh', character: 'Princess Irulan', profilePath: '/assets/media/cast/qqDsryavx9rwSMhDAxW6OC7oNQg.jpg' },
    { id: 1477961, name: 'Anya Taylor-Joy', character: 'Alia Atreides', profilePath: null },
    { id: 3810, name: 'Javier Bardem', character: 'Stilgar', profilePath: null },
  ],
  'movie:1368337': [
    { id: 1892, name: 'Matt Damon', character: 'Odysseus', profilePath: null },
    { id: 1136406, name: 'Tom Holland', character: 'Telemachus', profilePath: null },
    { id: 1813, name: 'Anne Hathaway', character: 'Penelope', profilePath: null },
    { id: 505710, name: 'Zendaya', character: 'Athena', profilePath: null },
    { id: 11288, name: 'Robert Pattinson', character: 'Antinous', profilePath: null },
  ],
  'movie:1400940': [
    { id: 1559615, name: 'Tom Rhys Harries', character: 'Matt Hagen / Clayface', profilePath: null },
    { id: 1621740, name: 'Naomi Ackie', character: 'Dr. Caitlin Bates', profilePath: null },
    { id: 929843, name: 'Max Minghella', character: 'Detective John', profilePath: null },
  ],
  'movie:1137888': [
    { id: 1100, name: 'Arnold Schwarzenegger', character: 'Santa Claus', profilePath: null },
    { id: 937006, name: 'Alan Ritchson', character: 'Vance', profilePath: null },
    { id: 1489211, name: 'Awkwafina', character: 'Tinsel', profilePath: null },
  ],
  'movie:791523': [
    { id: 1356210, name: 'Peyton Elizabeth Lee', character: 'Prue McKeel (voice)', profilePath: null },
    { id: 1552408, name: 'Jacob Tremblay', character: 'Curtis Mehlberg (voice)', profilePath: null },
    { id: 5292, name: 'Carey Mulligan', character: 'Alexandra (voice)', profilePath: null },
    { id: 932967, name: 'Mahershala Ali', character: 'Brenden (voice)', profilePath: null },
  ],
};

export const RECOMMENDATIONS_BY_TITLE_KEY: Record<string, Array<{ type: 'movie' | 'tv'; id: number }>> = {
  'movie:1003596': [
    { type: 'movie', id: 271110 },
    { type: 'movie', id: 299536 },
    { type: 'movie', id: 447365 },
    { type: 'movie', id: 320288 },
    { type: 'movie', id: 283995 },
    { type: 'movie', id: 10138 },
    { type: 'movie', id: 299534 },
    { type: 'movie', id: 1452 },
    { type: 'movie', id: 640146 },
    { type: 'movie', id: 1209288 },
    { type: 'movie', id: 634649 },
    { type: 'movie', id: 24428 },
  ],
  'tv:2734': [
    { type: 'tv', id: 91239 },
    { type: 'tv', id: 60679 },
    { type: 'tv', id: 1621 },
    { type: 'tv', id: 60681 },
    { type: 'tv', id: 210885 },
    { type: 'tv', id: 65319 },
    { type: 'tv', id: 4002 },
    { type: 'tv', id: 94192 },
    { type: 'tv', id: 1419 },
    { type: 'tv', id: 90766 },
    { type: 'tv', id: 83635 },
  ],
};

const SVU_SEASON_1_EPISODES: EpisodeItem[] = [
  {
    id: 27340101,
    seasonNumber: 1,
    episodeNumber: 1,
    name: 'Payback',
    airDate: '1999-09-20',
    runtime: 43,
    stillPath: null,
    overview:
      'Detectives Stabler and Benson investigate the murder and dismemberment of a taxi driver; the team discovers that he may have been a vicious Serbian war criminal living in the United States under a false identity.',
  },
  {
    id: 27340102,
    seasonNumber: 1,
    episodeNumber: 2,
    name: 'A Single Life',
    airDate: '1999-09-27',
    runtime: 43,
    stillPath: null,
    overview:
      'Benson and Stabler run into multiple dead ends while investigating the case of a woman who plummeted six stories to her death clad only in a slip.',
  },
  {
    id: 27340103,
    seasonNumber: 1,
    episodeNumber: 3,
    name: '...Or Just Look Like One',
    airDate: '1999-10-04',
    runtime: 43,
    stillPath: null,
    overview:
      'When a teen model is murdered and another is left for dead at a hospital emergency room, the team uncovers an insidious drug and sex conspiracy in the world of high fashion. Benson and Stabler enter into a modeling underworld of thoughtless parents, drug-dealing doctors and a trendy agency executive.',
  },
  {
    id: 27340104,
    seasonNumber: 1,
    episodeNumber: 4,
    name: 'Hysteria',
    airDate: '1999-10-11',
    runtime: 43,
    stillPath: null,
    overview:
      'When a young African-American woman is found dead, she is initially believed to be a prostitute and the latest in a long line of victims, but when looking into her home life Benson and Stabler realize that she does not fit the pattern, and may not be connected to the other deaths after all, but the other deaths have a connection no one anticipated.',
  },
  {
    id: 27340105,
    seasonNumber: 1,
    episodeNumber: 5,
    name: 'Wanderlust',
    airDate: '1999-10-18',
    runtime: 43,
    stillPath: null,
    overview:
      'When a world-traveling author is found dead in a room he rented from an alcoholic woman and her precocious 14-year-old daughter, the detectives are shocked to discover who the murderer is.',
  },
  {
    id: 27340106,
    seasonNumber: 1,
    episodeNumber: 6,
    name: 'Sophomore Jinx',
    airDate: '1999-10-25',
    runtime: 43,
    stillPath: null,
    overview:
      "A female student at an upper-class university is raped and murdered, and two of the college's basketball stars are suspected. However, the college blocks their investigation at every turn because they are not willing to risk the negative publicity that the investigation could bring to the school and the upcoming championship.",
  },
  {
    id: 27340107,
    seasonNumber: 1,
    episodeNumber: 7,
    name: 'Uncivilized',
    airDate: '1999-11-15',
    runtime: 43,
    stillPath: null,
    overview:
      "When a young boy is found raped and murdered in a field, suspicion leads detectives to a recently paroled child molester who lives in the neighborhood... Although they both hate what the man has done in the past, it is soon obvious to the detectives that the teenagers who initially steered them in the man's direction are hiding secrets of their own.",
  },
  {
    id: 27340108,
    seasonNumber: 1,
    episodeNumber: 8,
    name: 'Stalked',
    airDate: '1999-11-22',
    runtime: 43,
    stillPath: null,
    overview:
      "When an assistant district attorney is found raped and murdered in Central Park, the Special Victims Unit learn that she'd been stalked by a real estate agent whom she'd convicted of date rape. Benson lets her emotions get the best of her as she takes it upon herself to bring the suspected rapist to justice. Stabler tries to get the man's business partner to help him, but Benson may be the one who ends up needing help.",
  },
  {
    id: 27340109,
    seasonNumber: 1,
    episodeNumber: 9,
    name: 'Stocks & Bondage',
    airDate: '1999-11-29',
    runtime: 43,
    stillPath: null,
    overview:
      "An investment analyst is found hanged in her bedroom, and the Special Victims Unit explores her sordid sexual past to uncover her murderer's identity. The team uncovers the world of bondage and sado-masochism where they first investigate the woman's colleagues but are soon on the trail of a host of individuals involved in the world of whips and chains.",
  },
  {
    id: 27340110,
    seasonNumber: 1,
    episodeNumber: 10,
    name: 'Closure',
    airDate: '2000-01-07',
    runtime: 43,
    stillPath: null,
    overview:
      'When a woman is raped, she turns to the Special Victims Unit for help, but lack of evidence prevents them from apprehending the criminal. When the detectives revisit the case a few months later, they find the woman even less willing to talk about what happened, as she claims she has moved on. Things turn sticky when Benson and Cassidy spend the night together.',
  },
  {
    id: 27340111,
    seasonNumber: 1,
    episodeNumber: 11,
    name: 'Bad Blood',
    airDate: '2000-01-14',
    runtime: 43,
    stillPath: null,
    overview:
      "A moral coalition leader's gay son is found murdered on the roof of his apartment building. Initially, Benson and Stabler investigate his father, a Conservative well-known for his homophobic viewpoints, but once they start looking into the young man's living arrangements they realize the person they're looking for may be closer than they think. Munch tries to help Benson find the man who raped her mother, and could potentially be her father.",
  },
  {
    id: 27340112,
    seasonNumber: 1,
    episodeNumber: 12,
    name: 'Russian Love Poem',
    airDate: '2000-01-21',
    runtime: 43,
    stillPath: null,
    overview:
      'When a multi-millionaire is found strangled in his home, Benson and Stabler turn their suspicion to his long list of lovers, which includes both men and women. Detectives discover he was involved with a group of beautiful Russian women that came to the U.S. to take advantage of wealthy Americans.',
  },
  {
    id: 27340113,
    seasonNumber: 1,
    episodeNumber: 13,
    name: 'Disrobed',
    airDate: '2000-02-04',
    runtime: 43,
    stillPath: null,
    overview:
      'A judge who fought for the rights of abused women is found shot in his car under sordid circumstances, and the detectives uncover a case of corruption that leads to the state parole board. The team soon turns their eye to a battered wife with a secret.',
  },
  {
    id: 27340114,
    seasonNumber: 1,
    episodeNumber: 14,
    name: 'Limitations',
    airDate: '2000-02-11',
    runtime: 43,
    stillPath: null,
    overview:
      'At the request of a victim, the police commissioner comes to Cragen with a special request — close the five-year-old case of a serial rapist before the statute of limitations expires. The detectives finally get a lead but the investigation is hindered by one of the victims.',
  },
  {
    id: 27340115,
    seasonNumber: 1,
    episodeNumber: 15,
    name: 'Entitled (I)',
    airDate: '2000-02-18',
    runtime: 43,
    stillPath: null,
    overview:
      'After a salesman is murdered, the detectives turn their attention to the youngest daughter of a well-known family with some deep connections. But as they join forces with the officers from the two-seven, they realize that their case is connected with a long-unsolved case that Briscoe once handled years ago with his former partner Mike Logan. The crossover continues in Law & Order S10E14 Entitled (II).',
  },
  {
    id: 27340116,
    seasonNumber: 1,
    episodeNumber: 16,
    name: 'The Third Guy',
    airDate: '2000-02-25',
    runtime: 43,
    stillPath: null,
    overview:
      'An elderly woman is found tied up and sexually assaulted in her apartment, and suspicion is initially on the young men that had broken into her home and robbed her, but once the detectives are surprised to learn that the rape was committed after the robbery – by someone else.',
  },
  {
    id: 27340117,
    seasonNumber: 1,
    episodeNumber: 17,
    name: 'Misleader',
    airDate: '2000-03-31',
    runtime: 43,
    stillPath: null,
    overview:
      'The pregnant daughter-in-law of a Christian College president is murdered in her hotel room, and the detectives discover that the man had been involved in some very unholy activities.',
  },
  {
    id: 27340118,
    seasonNumber: 1,
    episodeNumber: 18,
    name: 'Chat Room',
    airDate: '2000-04-14',
    runtime: 43,
    stillPath: null,
    overview:
      'When a teenage girl comes into the squad room to tell the detectives that she was raped by a man she met on the Internet, the investigation leads the Special Victims Unit to a network of pedophiles and child pornographers.',
  },
  {
    id: 27340119,
    seasonNumber: 1,
    episodeNumber: 19,
    name: 'Contact',
    airDate: '2000-04-28',
    runtime: 43,
    stillPath: null,
    overview:
      "After seven young women in a six month time span are raped by a flash and dash assailant on the city subways, the brass calls in a psychiatrist to help the team get into the head of the perp. When he is caught, he possesses the driver's license of a new victim who could put him away.",
  },
  {
    id: 27340120,
    seasonNumber: 1,
    episodeNumber: 20,
    name: 'Remorse',
    airDate: '2000-05-05',
    runtime: 43,
    stillPath: null,
    overview:
      'A female television news reporter decides to go public with her story when she attacked and raped by two men, but the decision proves to be fatal.',
  },
  {
    id: 27340121,
    seasonNumber: 1,
    episodeNumber: 21,
    name: 'Nocturne',
    airDate: '2000-05-12',
    runtime: 43,
    stillPath: null,
    overview:
      'After a pharmacy turns over some disturbing photos of a young boy, a beloved neighborhood piano teacher is suspected of being a sexual predator who takes advantage of his innocent young students.',
  },
  {
    id: 27340122,
    seasonNumber: 1,
    episodeNumber: 22,
    name: 'Slaves',
    airDate: '2000-05-21',
    runtime: 43,
    stillPath: null,
    overview:
      'A Romanian immigrant is being held as a psychological prisoner by her abusive employer and his wife, who is also traumatized by years of abuse and is willing to commit murder to protect her husband. A forensic psychologist analyzes the team, and presents disturbing findings to Cragen, suggesting that one of the detectives be removed from the team.',
  },
];

export function buildSvuSeasons(): SeasonData[] {
  const seasons: SeasonData[] = [
    {
      seasonNumber: 1,
      name: 'Season 1',
      episodeCount: SVU_SEASON_1_EPISODES.length,
      airDate: '1999-09-20',
      episodes: SVU_SEASON_1_EPISODES,
    },
  ];
  for (let s = 2; s <= 28; s += 1) {
    const airYear = 1998 + s;
    const episodeCount = 22;
    const episodes: EpisodeItem[] = Array.from({ length: 12 }, (_, idx) => {
      const epNum = idx + 1;
      return {
        id: 27340000 + s * 100 + epNum,
        seasonNumber: s,
        episodeNumber: epNum,
        name: `Episode ${epNum}`,
        airDate: `${airYear}-10-${String(Math.min(28, epNum + 1)).padStart(2, '0')}`,
        runtime: 42,
        stillPath: null,
        overview: `Special Victims Unit investigates a high-stakes case in Season ${s}, Episode ${epNum}.`,
      };
    });
    seasons.push({
      seasonNumber: s,
      name: `Season ${s}`,
      episodeCount,
      airDate: `${airYear}-09-22`,
      episodes,
    });
  }
  return seasons;
}

export function buildDefaultSeasons(
  id: number,
  title: string,
  year: number,
  seasonCount = 2,
  runtime = 45
): SeasonData[] {
  const safeCount = Math.max(1, Math.min(seasonCount, 8));
  return Array.from({ length: safeCount }, (_, sIdx) => {
    const seasonNumber = sIdx + 1;
    const epCount = 8;
    const seasonYear = year + sIdx;
    const episodes: EpisodeItem[] = Array.from({ length: epCount }, (_, eIdx) => {
      const episodeNumber = eIdx + 1;
      return {
        id: id * 1000 + seasonNumber * 100 + episodeNumber,
        seasonNumber,
        episodeNumber,
        name: episodeNumber === 1 ? 'Premiere' : `Chapter ${episodeNumber}`,
        airDate: `${seasonYear}-0${Math.min(9, episodeNumber)}-15`,
        runtime,
        stillPath: null,
        overview: `${title} — Season ${seasonNumber}, Episode ${episodeNumber}.`,
      };
    });
    return {
      seasonNumber,
      name: `Season ${seasonNumber}`,
      episodeCount: epCount,
      airDate: `${seasonYear}-01-15`,
      episodes,
    };
  });
}
