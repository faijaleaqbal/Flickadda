import type { CastMember, EpisodeItem, SeasonData, TitleDetail } from '@/types/nextmax';

/**
 * Per-episode runtimes come strictly from provider episode metadata.
 * When unavailable, episode runtime stays omitted (null) rather than repeating series runtime.
 */
export const EPISODE_RUNTIME_SOURCE_BY_KEY: Record<string, number> = {};

export function resolveEpisodeRuntime(
  _detail: Pick<TitleDetail, 'type' | 'id' | 'runtime'>,
  episode: Pick<EpisodeItem, 'runtime'>
): number | null {
  return typeof episode.runtime === 'number' && episode.runtime > 0 ? episode.runtime : null;
}

export function getUnifiedSeasons(
  detail: Pick<TitleDetail, 'type' | 'id' | 'runtime' | 'seasons'>
): SeasonData[] {
  return detail.seasons;
}

export const CAST_BY_TITLE_KEY: Record<string, CastMember[]> = {
  "movie:1003596": [
    {
      "id": 3223,
      "name": "Robert Downey Jr.",
      "character": "Victor von Doom / Doctor Doom",
      "profilePath": "/assets/media/cast/5qHNjhtjMD4YWH3UP0rm4tKwxCL.jpg"
    },
    {
      "id": 16828,
      "name": "Chris Evans",
      "character": "Steve Rogers",
      "profilePath": "/assets/media/cast/3bOGNsHlrswhyW79uvIHH1V43JI.jpg"
    },
    {
      "id": 74568,
      "name": "Chris Hemsworth",
      "character": "Thor",
      "profilePath": "/assets/media/cast/piQGdoIQOF3C1EI5cbYZLAW1gfj.jpg"
    },
    {
      "id": 1253360,
      "name": "Pedro Pascal",
      "character": "Reed Richards / Mister Fantastic",
      "profilePath": "/assets/media/cast/oKcMbVn0NJTNzQt0ClKKvVXkm60.jpg"
    },
    {
      "id": 22226,
      "name": "Paul Rudd",
      "character": "Scott Lang / Ant-Man",
      "profilePath": "/assets/media/cast/6jtwNOLKy0LdsRAKwZqgYMAfd5n.jpg"
    },
    {
      "id": 53650,
      "name": "Anthony Mackie",
      "character": "Sam Wilson / Captain America",
      "profilePath": "/assets/media/cast/vecvTm7SimizluJkyIwBxeLbvRm.jpg"
    },
    {
      "id": 1373737,
      "name": "Florence Pugh",
      "character": "Yelena Belova",
      "profilePath": "/assets/media/cast/qqDsryavx9rwSMhDAxW6OC7oNQg.jpg"
    },
    {
      "id": 556356,
      "name": "Vanessa Kirby",
      "character": "Sue Storm / Invisible Woman",
      "profilePath": "/assets/media/cast/a8a9U00KL2JJkkekzhNnueIGKKF.jpg"
    },
    {
      "id": 19392,
      "name": "Ebon Moss-Bachrach",
      "character": "Ben Grimm / The Thing",
      "profilePath": "/assets/media/cast/xD8GVNayMpiTZxLfahy2DseYcQq.jpg"
    },
    {
      "id": 1090606,
      "name": "Wyatt Russell",
      "character": "John Walker",
      "profilePath": "/assets/media/cast/zIldBzXdBWskPZB7x35G2hYEVDo.jpg"
    },
    {
      "id": 38673,
      "name": "Channing Tatum",
      "character": "Gambit",
      "profilePath": "/assets/media/cast/4TpgnS6l8YUXSne9Av9nda6mjxY.jpg"
    },
    {
      "id": 1489211,
      "name": "Simu Liu",
      "character": "Shaun / Shang-Chi",
      "profilePath": "/assets/media/cast/cCx2OghLj9KN73oyRZe92i2p3Ih.jpg"
    }
  ],
  "tv:2734": [
    {
      "id": 41664,
      "name": "Mariska Hargitay",
      "character": "Olivia Benson",
      "profilePath": "/assets/media/cast/7tULgPSy5hksTi7mBF9uOnrrzHX.jpg"
    },
    {
      "id": 55538,
      "name": "Ice-T",
      "character": "Odafin 'Fin' Tutuola",
      "profilePath": "/assets/media/cast/96TdPckI16ggfHcPrSFf6bHYLLe.jpg"
    },
    {
      "id": 118595,
      "name": "Kelli Giddish",
      "character": "Amanda Rollins",
      "profilePath": "/assets/media/cast/3zcqEyAguRhYofePyJehWm19uUX.jpg"
    },
    {
      "id": 1230843,
      "name": "Peter Scanavino",
      "character": "Dominick 'Sonny' Carisi Jr.",
      "profilePath": "/assets/media/cast/kQzX89Ar4rEC1wwHcuDMr0YxUve.jpg"
    },
    {
      "id": 2158802,
      "name": "Aimé Donna Kelly",
      "character": "Renee Curry",
      "profilePath": "/assets/media/cast/jVf2XzJeFbzEopz5LGS3yIRPUoP.jpg"
    },
    {
      "id": 1528661,
      "name": "Kevin Kane",
      "character": "Terry Bruno",
      "profilePath": "/assets/media/cast/e0yDVCropmYrjJxHaVX0gxCiYiL.jpg"
    },
    {
      "id": 1859891,
      "name": "Corey Cott",
      "character": "Jake Griffin",
      "profilePath": "/assets/media/cast/308ot27uQ7tSCJCPYgZR0L5XApe.jpg"
    }
  ],
  "movie:1170608": [
    {
      "id": 1190668,
      "name": "Timothée Chalamet",
      "character": "Paul Atreides",
      "profilePath": "/assets/media/cast/timoth-e-chalamet-ee9af3247509.jpg"
    },
    {
      "id": 505710,
      "name": "Zendaya",
      "character": "Chani",
      "profilePath": "/assets/media/cast/zendaya-8d8f950f5306.jpg"
    },
    {
      "id": 1373737,
      "name": "Florence Pugh",
      "character": "Princess Irulan",
      "profilePath": "/assets/media/cast/qqDsryavx9rwSMhDAxW6OC7oNQg.jpg"
    },
    {
      "id": 1477961,
      "name": "Anya Taylor-Joy",
      "character": "Alia Atreides",
      "profilePath": "/assets/media/cast/anya-taylor-joy-493776cee4a4.jpg"
    },
    {
      "id": 3810,
      "name": "Javier Bardem",
      "character": "Stilgar",
      "profilePath": "/assets/media/cast/javier-bardem-c3bb2465eea0.jpg"
    }
  ],
  "movie:1368337": [
    {
      "id": 1892,
      "name": "Matt Damon",
      "character": "Odysseus",
      "profilePath": "/assets/media/cast/matt-damon-7375a81fa6f4.jpg"
    },
    {
      "id": 1136406,
      "name": "Tom Holland",
      "character": "Telemachus",
      "profilePath": "/assets/media/cast/tom-holland-a8e80c4936a6.jpg"
    },
    {
      "id": 1813,
      "name": "Anne Hathaway",
      "character": "Penelope",
      "profilePath": null
    },
    {
      "id": 505710,
      "name": "Zendaya",
      "character": "Athena",
      "profilePath": "/assets/media/cast/zendaya-8d8f950f5306.jpg"
    },
    {
      "id": 11288,
      "name": "Robert Pattinson",
      "character": "Antinous",
      "profilePath": "/assets/media/cast/robert-pattinson-88a72bdc5677.jpg"
    }
  ],
  "movie:1400940": [
    {
      "id": 1559615,
      "name": "Tom Rhys Harries",
      "character": "Matt Hagen / Clayface",
      "profilePath": null
    },
    {
      "id": 1621740,
      "name": "Naomi Ackie",
      "character": "Dr. Caitlin Bates",
      "profilePath": null
    },
    {
      "id": 929843,
      "name": "Max Minghella",
      "character": "Detective John",
      "profilePath": null
    }
  ],
  "movie:1137888": [
    {
      "id": 1100,
      "name": "Arnold Schwarzenegger",
      "character": "Santa Claus",
      "profilePath": null
    },
    {
      "id": 937006,
      "name": "Alan Ritchson",
      "character": "Vance",
      "profilePath": null
    },
    {
      "id": 1489211,
      "name": "Awkwafina",
      "character": "Tinsel",
      "profilePath": null
    }
  ],
  "movie:791523": [
    {
      "id": 1356210,
      "name": "Peyton Elizabeth Lee",
      "character": "Prue McKeel (voice)",
      "profilePath": null
    },
    {
      "id": 1552408,
      "name": "Jacob Tremblay",
      "character": "Curtis Mehlberg (voice)",
      "profilePath": null
    },
    {
      "id": 5292,
      "name": "Carey Mulligan",
      "character": "Alexandra (voice)",
      "profilePath": null
    },
    {
      "id": 932967,
      "name": "Mahershala Ali",
      "character": "Brenden (voice)",
      "profilePath": null
    }
  ],
  "movie:27205": [
    {
      "id": 6193,
      "name": "Leonardo DiCaprio",
      "character": "Dom Cobb",
      "profilePath": null
    },
    {
      "id": 24045,
      "name": "Joseph Gordon-Levitt",
      "character": "Arthur",
      "profilePath": null
    },
    {
      "id": 27578,
      "name": "Elliot Page",
      "character": "Ariadne",
      "profilePath": null
    },
    {
      "id": 2524,
      "name": "Tom Hardy",
      "character": "Eames",
      "profilePath": null
    },
    {
      "id": 3894,
      "name": "Ken Watanabe",
      "character": "Saito",
      "profilePath": null
    },
    {
      "id": 1733,
      "name": "Dileep Rao",
      "character": "Yusuf",
      "profilePath": null
    },
    {
      "id": 2037,
      "name": "Cillian Murphy",
      "character": "Robert Fischer",
      "profilePath": null
    },
    {
      "id": 2201,
      "name": "Tom Berenger",
      "character": "Peter Browning",
      "profilePath": null
    },
    {
      "id": 8299,
      "name": "Marion Cotillard",
      "character": "Mal",
      "profilePath": null
    },
    {
      "id": 3895,
      "name": "Michael Caine",
      "character": "Miles",
      "profilePath": null
    }
  ],
  "tv:1396": [
    {
      "id": 14245,
      "name": "Bryan Cranston",
      "character": "Walter White",
      "profilePath": "/assets/media/cast/bryan-cranston-1ae75abc8e99.jpg"
    },
    {
      "id": 12328,
      "name": "Aaron Paul",
      "character": "Jesse Pinkman",
      "profilePath": "/assets/media/cast/aaron-paul-d1c0610329bc.jpg"
    },
    {
      "id": 11207,
      "name": "Anna Gunn",
      "character": "Skyler White",
      "profilePath": "/assets/media/cast/anna-gunn-234101131201.jpg"
    },
    {
      "id": 31023,
      "name": "RJ Mitte",
      "character": "Walter White Jr.",
      "profilePath": "/assets/media/cast/rj-mitte-23bafced4c92.jpg"
    },
    {
      "id": 9,
      "name": "Dean Norris",
      "character": "Hank Schrader",
      "profilePath": "/assets/media/cast/dean-norris-b0c4a1c05153.jpg"
    },
    {
      "id": 8507,
      "name": "Betsy Brandt",
      "character": "Marie Schrader",
      "profilePath": "/assets/media/cast/betsy-brandt-26506bc774b5.jpg"
    },
    {
      "id": 21268,
      "name": "Bob Odenkirk",
      "character": "Saul Goodman",
      "profilePath": "/assets/media/cast/bob-odenkirk-9e98f4fa730d.jpg"
    },
    {
      "id": 12153,
      "name": "Jonathan Banks",
      "character": "Michael 'Mike' Ehrmantraut",
      "profilePath": "/assets/media/cast/jonathan-banks-2237f5f84c1a.jpg"
    },
    {
      "id": 2955,
      "name": "Giancarlo Esposito",
      "character": "Gustavo 'Gus' Fring",
      "profilePath": "/assets/media/cast/giancarlo-esposito-c18cb3fac414.jpg"
    },
    {
      "id": 8813,
      "name": "Jesse Plemons",
      "character": "Todd Alquist",
      "profilePath": "/assets/media/cast/jesse-plemons-a23e54284c5b.jpg"
    }
  ],
  "movie:923667": [
    {
      "id": 1938849,
      "name": "Eric Nam",
      "character": "Avatar Aang",
      "profilePath": null
    },
    {
      "id": 543530,
      "name": "Dave Bautista",
      "character": "Tagah",
      "profilePath": null
    },
    {
      "id": 1473493,
      "name": "Jessica Matten",
      "character": "Katara",
      "profilePath": null
    },
    {
      "id": 2475339,
      "name": "Román Zaragoza",
      "character": "Sokka",
      "profilePath": null
    },
    {
      "id": 1218312,
      "name": "Dionne Quan",
      "character": "Toph Beifong",
      "profilePath": null
    },
    {
      "id": 215055,
      "name": "Steven Yeun",
      "character": "Fire Lord Zuko",
      "profilePath": null
    },
    {
      "id": 103468,
      "name": "Taika Waititi",
      "character": "Gorillavark",
      "profilePath": null
    },
    {
      "id": 1775229,
      "name": "Geraldine Viswanathan",
      "character": "Kallik",
      "profilePath": null
    }
  ],
  "movie:20453": [
    {
      "id": 52763,
      "name": "Aamir Khan",
      "character": "Rancho",
      "profilePath": "/assets/media/cast/aamir-khan-e03a7268f55e.jpg"
    },
    {
      "id": 85519,
      "name": "R. Madhavan",
      "character": "Farhan Qureshi",
      "profilePath": "/assets/media/cast/r-madhavan-6c2716d00a43.jpg"
    },
    {
      "id": 85520,
      "name": "Sharman Joshi",
      "character": "Raju Rastogi",
      "profilePath": "/assets/media/cast/sharman-joshi-be2541977470.jpg"
    },
    {
      "id": 37233,
      "name": "Kareena Kapoor",
      "character": "Pia Sahastrabuddhe",
      "profilePath": "/assets/media/cast/kareena-kapoor-a93c797d2e64.jpg"
    },
    {
      "id": 85521,
      "name": "Boman Irani",
      "character": "Viru Sahastrabuddhe",
      "profilePath": "/assets/media/cast/boman-irani-cb0b6d152a18.jpg"
    },
    {
      "id": 85522,
      "name": "Omi Vaidya",
      "character": "Chatur Ramalingam",
      "profilePath": "/assets/media/cast/omi-vaidya-3eab1fdc9817.jpg"
    },
    {
      "id": 85523,
      "name": "Mona Singh",
      "character": "Mona Sahastrabuddhe",
      "profilePath": null
    }
  ],
  "tv:101352": [
    {
      "id": 1620101,
      "name": "Jitendra Kumar",
      "character": "Abhishek Tripathi",
      "profilePath": "/assets/media/cast/jitendra-kumar-99b9680c165a.jpg"
    },
    {
      "id": 85540,
      "name": "Raghubir Yadav",
      "character": "Brij Bhushan Dubey",
      "profilePath": "/assets/media/cast/raghubir-yadav-4d64e91c349b.jpg"
    },
    {
      "id": 85541,
      "name": "Neena Gupta",
      "character": "Manju Devi",
      "profilePath": "/assets/media/cast/neena-gupta-1898cd74fb4d.jpg"
    },
    {
      "id": 2299401,
      "name": "Chandan Roy",
      "character": "Vikas Shukla",
      "profilePath": "/assets/media/cast/chandan-roy-24efe87e7e8f.jpg"
    },
    {
      "id": 2299402,
      "name": "Faisal Malik",
      "character": "Prahlad Pandey",
      "profilePath": null
    }
  ],
  "tv:79352": [
    {
      "id": 85401,
      "name": "Saif Ali Khan",
      "character": "Sartaj Singh",
      "profilePath": "/assets/media/cast/saif-ali-khan-5f2dd4785633.jpg"
    },
    {
      "id": 85047,
      "name": "Nawazuddin Siddiqui",
      "character": "Ganesh Gaitonde",
      "profilePath": "/assets/media/cast/nawazuddin-siddiqui-f791253f89ca.jpg"
    },
    {
      "id": 1123401,
      "name": "Neeraj Kabi",
      "character": "DCP Parulkar",
      "profilePath": "/assets/media/cast/neeraj-kabi-c7745898b2c7.jpg"
    },
    {
      "id": 1106801,
      "name": "Radhika Apte",
      "character": "Anjali Mathur",
      "profilePath": "/assets/media/cast/radhika-apte-b04471ece4da.jpg"
    },
    {
      "id": 1207801,
      "name": "Pankaj Tripathi",
      "character": "Guruji",
      "profilePath": "/assets/media/cast/pankaj-tripathi-1c0190f20b59.jpg"
    },
    {
      "id": 85402,
      "name": "Kalki Koechlin",
      "character": "Batya Abelman",
      "profilePath": "/assets/media/cast/kalki-koechlin-9782db9dd26a.jpg"
    }
  ],
  "tv:70523": [
    {
      "id": 166466,
      "name": "Louis Hofmann",
      "character": "Jonas Kahnwald",
      "profilePath": "/assets/media/cast/louis-hofmann-a360af1e5558.jpg"
    },
    {
      "id": 99978,
      "name": "Karoline Eichhorn",
      "character": "Charlotte Doppler",
      "profilePath": "/assets/media/cast/karoline-eichhorn-02b4d2045372.jpg"
    },
    {
      "id": 112226,
      "name": "Stephan Kampwirth",
      "character": "Peter Doppler",
      "profilePath": "/assets/media/cast/stephan-kampwirth-333e6faf2354.jpg"
    },
    {
      "id": 166474,
      "name": "Maja Schöne",
      "character": "Hannah Kahnwald",
      "profilePath": "/assets/media/cast/maja-sch-ne-43eeb564d873.jpg"
    },
    {
      "id": 194867,
      "name": "Lisa Vicari",
      "character": "Martha Nielsen",
      "profilePath": "/assets/media/cast/lisa-vicari-0d48b7be6dc9.jpg"
    },
    {
      "id": 99061,
      "name": "Jördis Triebel",
      "character": "Katharina Nielsen",
      "profilePath": "/assets/media/cast/j-rdis-triebel-4f6f6dfbcc3a.jpg"
    },
    {
      "id": 111266,
      "name": "Andreas Pietschmann",
      "character": "The Stranger",
      "profilePath": "/assets/media/cast/andreas-pietschmann-d04e07bac357.jpg"
    },
    {
      "id": 194869,
      "name": "Paul Lux",
      "character": "Bartosz Tiedemann",
      "profilePath": "/assets/media/cast/paul-lux-99d97c7bd8ca.jpg"
    },
    {
      "id": 166467,
      "name": "Oliver Masucci",
      "character": "Ulrich Nielsen",
      "profilePath": "/assets/media/cast/oliver-masucci-971aad44de88.jpg"
    },
    {
      "id": 194868,
      "name": "Moritz Jahn",
      "character": "Magnus Nielsen",
      "profilePath": "/assets/media/cast/moritz-jahn-cd6655c3c42d.jpg"
    }
  ],
  "tv:4057": [
    {
      "id": 12227,
      "name": "Kirsten Vangsness",
      "character": "Penelope Garcia",
      "profilePath": "/assets/media/cast/kirsten-vangsness-8eb8fd1b3e86.jpg"
    },
    {
      "id": 12226,
      "name": "A.J. Cook",
      "character": "Jennifer \"JJ\" Jareau",
      "profilePath": "/assets/media/cast/a-j-cook-e8aec01ca6d2.jpg"
    },
    {
      "id": 12228,
      "name": "Joe Mantegna",
      "character": "David Rossi",
      "profilePath": "/assets/media/cast/joe-mantegna-a0f15e2c9d36.jpg"
    },
    {
      "id": 12225,
      "name": "Matthew Gray Gubler",
      "character": "Dr. Spencer Reid",
      "profilePath": "/assets/media/cast/matthew-gray-gubler-84c8cabf77fe.jpg"
    },
    {
      "id": 12223,
      "name": "Thomas Gibson",
      "character": "Aaron \"Hotch\" Hotchner",
      "profilePath": "/assets/media/cast/thomas-gibson-c4c91f973448.jpg"
    },
    {
      "id": 12224,
      "name": "Shemar Moore",
      "character": "Derek Morgan",
      "profilePath": "/assets/media/cast/shemar-moore-b0b1296be6db.jpg"
    },
    {
      "id": 12230,
      "name": "Paget Brewster",
      "character": "Emily Prentiss",
      "profilePath": "/assets/media/cast/paget-brewster-e02f06c410c5.jpg"
    },
    {
      "id": 5722,
      "name": "Aisha Tyler",
      "character": "Dr. Tara Elisabeth Lewis",
      "profilePath": "/assets/media/cast/aisha-tyler-845a50f5dcf1.jpg"
    },
    {
      "id": 21734,
      "name": "Adam Rodriguez",
      "character": "Luke Alvez",
      "profilePath": "/assets/media/cast/adam-rodriguez-fb2ab468a887.jpg"
    },
    {
      "id": 5621,
      "name": "Daniel Henney",
      "character": "Matthew Simmons",
      "profilePath": "/assets/media/cast/daniel-henney-5d9ac874a95e.jpg"
    }
  ],
  "tv:312359": [
    {
      "id": 125485,
      "name": "Masako Nozawa",
      "character": "Son Goku",
      "profilePath": "/assets/media/cast/masako-nozawa-5a80ba41ed23.jpg"
    },
    {
      "id": 66068,
      "name": "Kouichi Yamadera",
      "character": "Beerus",
      "profilePath": "/assets/media/cast/kouichi-yamadera-039187fa7cc9.jpg"
    },
    {
      "id": 505333,
      "name": "Seiichi Morita",
      "character": "Whis",
      "profilePath": null
    },
    {
      "id": 87991,
      "name": "Ryo Horikawa",
      "character": "Vegeta",
      "profilePath": "/assets/media/cast/ryo-horikawa-a3ffcd5b8fef.jpg"
    },
    {
      "id": 132536,
      "name": "Naoko Watanabe",
      "character": "Chichi",
      "profilePath": "/assets/media/cast/naoko-watanabe-d8d08e6b4f30.jpg"
    },
    {
      "id": 505334,
      "name": "Noriji Yanami",
      "character": "King Kai",
      "profilePath": null
    },
    {
      "id": 87998,
      "name": "Ryôichi Tanaka",
      "character": "Old Kai",
      "profilePath": "/assets/media/cast/ry-ichi-tanaka-364784982f0f.jpg"
    },
    {
      "id": 5375,
      "name": "Unshō Ishizuka",
      "character": "Mr. Satan",
      "profilePath": "/assets/media/cast/unsh-ishizuka-9db471654d05.jpg"
    },
    {
      "id": 128072,
      "name": "Shoko Nakagawa",
      "character": "Prophecy Fish",
      "profilePath": "/assets/media/cast/shoko-nakagawa-1d6f352b968d.jpg"
    }
  ],
  "movie:1311031": [
    {
      "id": 111635,
      "name": "Natsuki Hanae",
      "character": "Tanjirou Kamado (voice)",
      "profilePath": "/assets/media/cast/natsuki-hanae-fa715e87e0ac.png"
    },
    {
      "id": 95356,
      "name": "Hiro Shimono",
      "character": "Zenitsu Agatsuma (voice)",
      "profilePath": "/assets/media/cast/hiro-shimono-fb434a1a239e.png"
    },
    {
      "id": 95079,
      "name": "Takahiro Sakurai",
      "character": "Giyuu Tomioka (voice)",
      "profilePath": "/assets/media/cast/takahiro-sakurai-614304c3aec9.jpg"
    },
    {
      "id": 95869,
      "name": "Saori Hayami",
      "character": "Shinobu Kochou (voice)",
      "profilePath": "/assets/media/cast/saori-hayami-e28c1f084d03.png"
    },
    {
      "id": 95017,
      "name": "Akira Ishida",
      "character": "Akaza (voice)",
      "profilePath": "/assets/media/cast/akira-ishida-70422cdf6d2b.png"
    },
    {
      "id": 95065,
      "name": "Mamoru Miyano",
      "character": "Douma (voice)",
      "profilePath": "/assets/media/cast/mamoru-miyano-ccfe17697b5c.png"
    },
    {
      "id": 100626,
      "name": "Yoshimasa Hosoya",
      "character": "Kaigaku (voice)",
      "profilePath": "/assets/media/cast/yoshimasa-hosoya-f10ed38ab8ad.jpg"
    },
    {
      "id": 119722,
      "name": "Akari Kitou",
      "character": "Nezuko Kamado (voice)",
      "profilePath": "/assets/media/cast/akari-kitou-917ec6b93584.jpg"
    }
  ],
  "tv:30984": [
    {
      "id": 95205,
      "name": "Masakazu Morita",
      "character": "Ichigo Kurosaki (voice)",
      "profilePath": "/assets/media/cast/masakazu-morita-04c4dcfd36ef.jpg"
    },
    {
      "id": 95152,
      "name": "Fumiko Orikasa",
      "character": "Rukia Kuchiki (voice)",
      "profilePath": "/assets/media/cast/fumiko-orikasa-b98b26ff12d6.jpg"
    },
    {
      "id": 95073,
      "name": "Yuki Matsuoka",
      "character": "Orihime Inoue (voice)",
      "profilePath": "/assets/media/cast/yuki-matsuoka-50dc848e2bc3.png"
    },
    {
      "id": 95016,
      "name": "Noriaki Sugiyama",
      "character": "Uryuu Ishida (voice)",
      "profilePath": "/assets/media/cast/noriaki-sugiyama-94047a2080ce.png"
    },
    {
      "id": 95025,
      "name": "Hiroki Yasumoto",
      "character": "Yasutora Sado (voice)",
      "profilePath": "/assets/media/cast/hiroki-yasumoto-748491cc9f93.jpg"
    },
    {
      "id": 95221,
      "name": "Kentarou Itou",
      "character": "Renji Abarai (voice)",
      "profilePath": "/assets/media/cast/kentarou-itou-e6ac7722d101.jpg"
    },
    {
      "id": 95022,
      "name": "Shinichirou Miki",
      "character": "Kisuke Urahara (voice)",
      "profilePath": "/assets/media/cast/shinichirou-miki-8ce1995a0a61.png"
    },
    {
      "id": 95082,
      "name": "Romi Park",
      "character": "Toushirou Hitsugaya (voice)",
      "profilePath": "/assets/media/cast/romi-park-576ea48c5cbc.png"
    }
  ],
  "tv:209867": [
    {
      "id": 112215,
      "name": "Atsumi Tanezaki",
      "character": "Frieren (voice)",
      "profilePath": "/assets/media/cast/atsumi-tanezaki-b4b744323d0e.jpg"
    },
    {
      "id": 124390,
      "name": "Kana Ichinose",
      "character": "Fern (voice)",
      "profilePath": "/assets/media/cast/kana-ichinose-39c3302aa065.png"
    },
    {
      "id": 95236,
      "name": "Hiroki Touchi",
      "character": "Heiter (voice)",
      "profilePath": "/assets/media/cast/hiroki-touchi-5032e765e372.png"
    },
    {
      "id": 95270,
      "name": "Nobuhiko Okamoto",
      "character": "Himmel (voice)",
      "profilePath": "/assets/media/cast/nobuhiko-okamoto-73dc8e05c790.png"
    },
    {
      "id": 95926,
      "name": "Youji Ueda",
      "character": "Eisen (voice)",
      "profilePath": "/assets/media/cast/youji-ueda-04bfe0291ffc.png"
    },
    {
      "id": 133507,
      "name": "Chiaki Kobayashi",
      "character": "Stark (voice)",
      "profilePath": "/assets/media/cast/chiaki-kobayashi-8ddb1ceee834.jpg"
    },
    {
      "id": 118738,
      "name": "Shizuka Ishigami",
      "character": "Laufen (voice)",
      "profilePath": "/assets/media/cast/shizuka-ishigami-f9045f5ef693.png"
    },
    {
      "id": 132768,
      "name": "Ikumi Hasegawa",
      "character": "Übel (voice)",
      "profilePath": "/assets/media/cast/ikumi-hasegawa-9086c8913021.png"
    }
  ],
  "tv:284445": [
    {
      "id": 118602,
      "name": "Reina Ueda",
      "character": "Shizuka Kuze (voice)",
      "profilePath": "/assets/media/cast/reina-ueda-614d74a58a3c.jpg"
    },
    {
      "id": 95500,
      "name": "Kurumi Mamiya",
      "character": "Takopi (voice)",
      "profilePath": "/assets/media/cast/kurumi-mamiya-e2e73f877d5f.jpg"
    },
    {
      "id": 121961,
      "name": "Konomi Kohara",
      "character": "Marina Kirarazaka (voice)",
      "profilePath": "/assets/media/cast/konomi-kohara-f25d6d2ae52b.png"
    },
    {
      "id": 182100,
      "name": "Anna Nagase",
      "character": "Naoki Azuma (voice)",
      "profilePath": "/assets/media/cast/anna-nagase-2768e01a0186.png"
    },
    {
      "id": 119740,
      "name": "Natsumi Fujiwara",
      "character": "Chappy (voice)",
      "profilePath": "/assets/media/cast/natsumi-fujiwara-34432c574db6.png"
    },
    {
      "id": 110743,
      "name": "Ryouta Oosaka",
      "character": "Junya Azuma (voice)",
      "profilePath": "/assets/media/cast/ryouta-oosaka-23e678d2d2bf.png"
    },
    {
      "id": 96504,
      "name": "Ayumi Tsunematsu",
      "character": "Marina no Haha (voice)",
      "profilePath": "/assets/media/cast/ayumi-tsunematsu-2f59755a5cd3.png"
    },
    {
      "id": 119707,
      "name": "Mari Hino",
      "character": "Sensei (voice)",
      "profilePath": "/assets/media/cast/mari-hino-834a4ab7b117.png"
    }
  ],
  "tv:65733": [
    {
      "id": 96151,
      "name": "Noriko Ohara",
      "character": "Nobita Nobi (voice)",
      "profilePath": "/assets/media/cast/noriko-ohara-b857d90085db.png"
    },
    {
      "id": 95557,
      "name": "Masako Nozawa",
      "character": "Doraemon (voice)",
      "profilePath": "/assets/media/cast/masako-nozawa-4a07b0e38acd.png"
    },
    {
      "id": 101463,
      "name": "Michiko Nomura",
      "character": "Shizuka Minamoto (voice)",
      "profilePath": "/assets/media/cast/michiko-nomura-306cc3ee0584.png"
    },
    {
      "id": 96241,
      "name": "Shun Yashiro",
      "character": "Suneo Honekawa (voice)",
      "profilePath": "/assets/media/cast/shun-yashiro-7dcd986ef6d4.jpg"
    },
    {
      "id": 105182,
      "name": "Sumiko Shirakawa",
      "character": "Hidetoshi Dekisugi (voice)",
      "profilePath": "/assets/media/cast/sumiko-shirakawa-b24184a675bd.jpg"
    }
  ],
  "tv:60572": [
    {
      "id": 95212,
      "name": "Daisuke Ono",
      "character": "Dande (voice)",
      "profilePath": "/assets/media/cast/daisuke-ono-922c5e228a42.png"
    },
    {
      "id": 95594,
      "name": "Kei Shindou",
      "character": "Lillie (voice)",
      "profilePath": "/assets/media/cast/kei-shindou-89e71e5cdf17.png"
    },
    {
      "id": 100427,
      "name": "Takaya Hashi",
      "character": "Fleur-de-lis (voice)",
      "profilePath": "/assets/media/cast/takaya-hashi-9ee2fb42ccba.png"
    },
    {
      "id": 106817,
      "name": "Yoshitsugu Matsuoka",
      "character": "N Harmonia (voice)",
      "profilePath": "/assets/media/cast/yoshitsugu-matsuoka-f27ff89d5acf.png"
    },
    {
      "id": 95160,
      "name": "Takehito Koyasu",
      "character": "Ghetsis Harmonia (voice)",
      "profilePath": "/assets/media/cast/takehito-koyasu-a6b4a9cbc8d9.jpg"
    },
    {
      "id": 106622,
      "name": "Ayane Sakura",
      "character": "Higana (voice)",
      "profilePath": "/assets/media/cast/ayane-sakura-45303d3262a6.png"
    },
    {
      "id": 116155,
      "name": "Akane Fujita",
      "character": "Koume (voice)",
      "profilePath": "/assets/media/cast/akane-fujita-e6f2fb413d4a.png"
    },
    {
      "id": 106359,
      "name": "Suzuko Mimori",
      "character": "Blue (voice)",
      "profilePath": "/assets/media/cast/suzuko-mimori-997b833d69af.png"
    }
  ],
  "tv:57775": [
    {
      "id": 95345,
      "name": "TARAKO",
      "character": "Momoko Sakura (voice)",
      "profilePath": "/assets/media/cast/tarako-541408a83fc5.jpg"
    },
    {
      "id": 95488,
      "name": "Masami Kikuchi",
      "character": "Kazuhiko Hanawa (voice)",
      "profilePath": "/assets/media/cast/masami-kikuchi-e9b26fec42fd.png"
    },
    {
      "id": 96600,
      "name": "Miki Narahashi",
      "character": "Hanako Migiwa (voice)",
      "profilePath": "/assets/media/cast/miki-narahashi-af61749854ab.png"
    },
    {
      "id": 210750,
      "name": "Kyouya Kimura",
      "character": "Narrator (voice)",
      "profilePath": "/assets/media/cast/kyouya-kimura-6504d1e460f3.png"
    },
    {
      "id": 95674,
      "name": "Naoko Watanabe",
      "character": "Tamae Honami (voice)",
      "profilePath": "/assets/media/cast/naoko-watanabe-b1a1fb2590c6.jpg"
    },
    {
      "id": 95485,
      "name": "Yuuko Mizutani",
      "character": "Sakiko Sakura (voice)",
      "profilePath": "/assets/media/cast/yuuko-mizutani-feaf556795f2.png"
    },
    {
      "id": 95157,
      "name": "Nobuo Tobita",
      "character": "Sueo Maruo (voice)",
      "profilePath": "/assets/media/cast/nobuo-tobita-7b0cb44cda0c.png"
    },
    {
      "id": 106122,
      "name": "Teiyuu Ichiryuusai",
      "character": "Sumire Sakura (voice)",
      "profilePath": "/assets/media/cast/teiyuu-ichiryuusai-78982a982317.png"
    }
  ],
  "tv:31910": [
    {
      "id": 95015,
      "name": "Junko Takeuchi",
      "character": "Naruto Uzumaki (voice)",
      "profilePath": "/assets/media/cast/junko-takeuchi-3848850f3770.png"
    },
    {
      "id": 95602,
      "name": "Mie Sonozaki",
      "character": "Ryuuzetsu (voice)",
      "profilePath": "/assets/media/cast/mie-sonozaki-2970e24fbe25.jpg"
    },
    {
      "id": 95563,
      "name": "Masaki Terasoma",
      "character": "Mui (voice)",
      "profilePath": "/assets/media/cast/masaki-terasoma-8c831a1ed68e.png"
    },
    {
      "id": 95021,
      "name": "Kazuhiko Inoue",
      "character": "Kakashi Hatake (voice)",
      "profilePath": "/assets/media/cast/kazuhiko-inoue-fedc2c87d9b3.png"
    },
    {
      "id": 95300,
      "name": "Chie Nakamura",
      "character": "Sakura Haruno (voice)",
      "profilePath": "/assets/media/cast/chie-nakamura-d3160cb1e008.png"
    },
    {
      "id": 95143,
      "name": "Youichi Masukawa",
      "character": "Rock Lee (voice)",
      "profilePath": "/assets/media/cast/youichi-masukawa-8c2ad5bf0b9d.jpg"
    },
    {
      "id": 95081,
      "name": "Nana Mizuki",
      "character": "Hinata Hyuuga (voice)",
      "profilePath": "/assets/media/cast/nana-mizuki-0293548ea628.png"
    },
    {
      "id": 95408,
      "name": "Kouichi Toochika",
      "character": "Neji Hyuuga (voice)",
      "profilePath": "/assets/media/cast/kouichi-toochika-e1871494285c.jpg"
    }
  ],
  "tv:30983": [
    {
      "id": 95024,
      "name": "Minami Takayama",
      "character": "Conan Edogawa (voice)",
      "profilePath": "/assets/media/cast/minami-takayama-8cca841fc323.png"
    },
    {
      "id": 95113,
      "name": "Rikiya Koyama",
      "character": "Kogorou Mouri (voice)",
      "profilePath": "/assets/media/cast/rikiya-koyama-df086585a707.png"
    },
    {
      "id": 95496,
      "name": "Wakana Yamazaki",
      "character": "Ran Mouri (voice)",
      "profilePath": "/assets/media/cast/wakana-yamazaki-2469dbaab93a.png"
    },
    {
      "id": 95014,
      "name": "Megumi Hayashibara",
      "character": "Ai Haibara (voice)",
      "profilePath": "/assets/media/cast/megumi-hayashibara-ecc354214c15.png"
    },
    {
      "id": 95497,
      "name": "Gara Takashima",
      "character": "Eri Kisaki (voice)",
      "profilePath": "/assets/media/cast/gara-takashima-6d5ee6600b83.png"
    },
    {
      "id": 95518,
      "name": "Ryou Horikawa",
      "character": "Heiji Hattori (voice)",
      "profilePath": "/assets/media/cast/ryou-horikawa-a5cc72e0eb05.png"
    },
    {
      "id": 95067,
      "name": "Kappei Yamaguchi",
      "character": "Kaito Kuroba (voice)",
      "profilePath": "/assets/media/cast/kappei-yamaguchi-dc19b5c46320.png"
    },
    {
      "id": 95516,
      "name": "Naoko Matsui",
      "character": "Sonoko Suzuki (voice)",
      "profilePath": "/assets/media/cast/naoko-matsui-e6f01adfe259.jpg"
    }
  ],
  "tv:46392": [
    {
      "id": 95539,
      "name": "Yumiko Kobayashi",
      "character": "Shoubu Kirifuda (voice)",
      "profilePath": "/assets/media/cast/yumiko-kobayashi-dd00b76fe20c.png"
    },
    {
      "id": 95329,
      "name": "Saki Nakajima",
      "character": "Mimi Tasogare (voice)",
      "profilePath": "/assets/media/cast/saki-nakajima-a6b47a6b3315.jpg"
    },
    {
      "id": 95440,
      "name": "Daisuke Kishio",
      "character": "Kyoushirou Kokujou (voice)",
      "profilePath": "/assets/media/cast/daisuke-kishio-ded55313ce71.png"
    },
    {
      "id": 95374,
      "name": "Yuka Imai",
      "character": "Rekuta Kadoko (voice)",
      "profilePath": "/assets/media/cast/yuka-imai-de513c456aca.jpg"
    },
    {
      "id": 95062,
      "name": "Junko Minagawa",
      "character": "Hakuou (voice)",
      "profilePath": "/assets/media/cast/junko-minagawa-c8218d76a3a7.jpg"
    },
    {
      "id": 95135,
      "name": "Saeko Chiba",
      "character": "Saiyuki Manaka (voice)",
      "profilePath": "/assets/media/cast/saeko-chiba-3ea45b635dab.png"
    },
    {
      "id": 95020,
      "name": "Katsuyuki Konishi",
      "character": "Knight (voice)",
      "profilePath": "/assets/media/cast/katsuyuki-konishi-abc0f7bc75a9.png"
    },
    {
      "id": 95235,
      "name": "Keisuke Oda",
      "character": "Makoto Aizen (voice)",
      "profilePath": "/assets/media/cast/keisuke-oda-e37e33a255aa.jpg"
    }
  ],
  "tv:46298": [
    {
      "id": 95546,
      "name": "Kanako Mitsuhashi",
      "character": "Killua Zoldyck (voice)",
      "profilePath": "/assets/media/cast/kanako-mitsuhashi-1ed089daa103.png"
    },
    {
      "id": 95688,
      "name": "Yuki Kaida",
      "character": "Kurapika (voice)",
      "profilePath": "/assets/media/cast/yuki-kaida-dc1e18eda10d.png"
    },
    {
      "id": 95936,
      "name": "Hozumi Gouda",
      "character": "Leorio Paradinight (voice)",
      "profilePath": "/assets/media/cast/hozumi-gouda-9b3c44e974b8.png"
    },
    {
      "id": 95015,
      "name": "Junko Takeuchi",
      "character": "Gon Freecss (voice)",
      "profilePath": "/assets/media/cast/junko-takeuchi-3848850f3770.png"
    },
    {
      "id": 95236,
      "name": "Hiroki Touchi",
      "character": "Ging Freecss (voice)",
      "profilePath": "/assets/media/cast/hiroki-touchi-5032e765e372.png"
    },
    {
      "id": 95064,
      "name": "Hiroki Takahashi",
      "character": "Hisoka Morow (voice)",
      "profilePath": "/assets/media/cast/hiroki-takahashi-3cbe0aeb15cb.jpg"
    },
    {
      "id": 95622,
      "name": "Urara Takano",
      "character": "Illumi Zoldyck (voice)",
      "profilePath": "/assets/media/cast/urara-takano-119c354e4ed7.png"
    },
    {
      "id": 95825,
      "name": "Yoshikazu Nagano",
      "character": "Chrollo Lucilfer (voice)",
      "profilePath": "/assets/media/cast/yoshikazu-nagano-170e3907103c.jpg"
    }
  ],
  "tv:57911": [
    {
      "id": 96151,
      "name": "Noriko Ohara",
      "character": "Nobita Nobi (voice)",
      "profilePath": "/assets/media/cast/noriko-ohara-b857d90085db.png"
    },
    {
      "id": 95557,
      "name": "Masako Nozawa",
      "character": "Doraemon (voice)",
      "profilePath": "/assets/media/cast/masako-nozawa-4a07b0e38acd.png"
    },
    {
      "id": 101463,
      "name": "Michiko Nomura",
      "character": "Shizuka Minamoto (voice)",
      "profilePath": "/assets/media/cast/michiko-nomura-306cc3ee0584.png"
    },
    {
      "id": 96241,
      "name": "Shun Yashiro",
      "character": "Suneo Honekawa (voice)",
      "profilePath": "/assets/media/cast/shun-yashiro-7dcd986ef6d4.jpg"
    },
    {
      "id": 105182,
      "name": "Sumiko Shirakawa",
      "character": "Hidetoshi Dekisugi (voice)",
      "profilePath": "/assets/media/cast/sumiko-shirakawa-b24184a675bd.jpg"
    }
  ],
  "tv:65942": [
    {
      "id": 119331,
      "name": "Rie Takahashi",
      "character": "Emilia (voice)",
      "profilePath": "/assets/media/cast/rie-takahashi-954fcc2b4db4.jpg"
    },
    {
      "id": 118407,
      "name": "Yuusuke Kobayashi",
      "character": "Subaru Natsuki (voice)",
      "profilePath": "/assets/media/cast/yuusuke-kobayashi-2e43aa2d600c.png"
    },
    {
      "id": 106297,
      "name": "Inori Minase",
      "character": "Rem (voice)",
      "profilePath": "/assets/media/cast/inori-minase-7c185055fb7a.jpg"
    },
    {
      "id": 107212,
      "name": "Rie Murakawa",
      "character": "Ram (voice)",
      "profilePath": "/assets/media/cast/rie-murakawa-a106d7066297.png"
    },
    {
      "id": 107652,
      "name": "Chinatsu Akasaki",
      "character": "Felt (voice)",
      "profilePath": "/assets/media/cast/chinatsu-akasaki-aa0545988d2d.jpg"
    },
    {
      "id": 95513,
      "name": "Yuuichi Nakamura",
      "character": "Reinhard van Astrea (voice)",
      "profilePath": "/assets/media/cast/yuuichi-nakamura-a61e757db0c9.png"
    },
    {
      "id": 106817,
      "name": "Yoshitsugu Matsuoka",
      "character": "Petelgeuse Romanee-Conti (voice)",
      "profilePath": "/assets/media/cast/yoshitsugu-matsuoka-f27ff89d5acf.png"
    },
    {
      "id": 95116,
      "name": "Kana Ueda",
      "character": "Anastasia Hoshin (voice)",
      "profilePath": "/assets/media/cast/kana-ueda-37f849fcdd7a.png"
    }
  ],
  "tv:45247": [
    {
      "id": 106787,
      "name": "Asami Seto",
      "character": "Chihaya Ayase (voice)",
      "profilePath": "/assets/media/cast/asami-seto-01135d14da55.jpg"
    },
    {
      "id": 95065,
      "name": "Mamoru Miyano",
      "character": "Taichi Mashima (voice)",
      "profilePath": "/assets/media/cast/mamoru-miyano-ccfe17697b5c.png"
    },
    {
      "id": 100626,
      "name": "Yoshimasa Hosoya",
      "character": "Arata Wataya (voice)",
      "profilePath": "/assets/media/cast/yoshimasa-hosoya-f10ed38ab8ad.jpg"
    },
    {
      "id": 105765,
      "name": "Ai Kayano",
      "character": "Kanade Ooe (voice)",
      "profilePath": "/assets/media/cast/ai-kayano-9f26fdb865d8.png"
    },
    {
      "id": 96659,
      "name": "Tooru Nara",
      "character": "Yuusei Nishida (voice)",
      "profilePath": "/assets/media/cast/tooru-nara-713dd2f02ea4.png"
    },
    {
      "id": 95556,
      "name": "Tsubasa Yonaga",
      "character": "Tsutomu Komano (voice)",
      "profilePath": "/assets/media/cast/tsubasa-yonaga-8b458ad24644.png"
    },
    {
      "id": 95123,
      "name": "Kazuya Nakai",
      "character": "Hiro Kinashi (voice)",
      "profilePath": "/assets/media/cast/kazuya-nakai-72615adf8a50.jpg"
    },
    {
      "id": 95357,
      "name": "Unshou Ishizuka",
      "character": "Hideo Harada (voice)",
      "profilePath": "/assets/media/cast/unshou-ishizuka-9062067b8d08.png"
    }
  ],
  "tv:95479": [
    {
      "id": 119617,
      "name": "Yuuma Uchida",
      "character": "Megumi Fushiguro (voice)",
      "profilePath": "/assets/media/cast/yuuma-uchida-4f39770ed81f.png"
    },
    {
      "id": 119319,
      "name": "Junya Enoki",
      "character": "Yuuji Itadori (voice)",
      "profilePath": "/assets/media/cast/junya-enoki-429b6ad3e809.png"
    },
    {
      "id": 95513,
      "name": "Yuuichi Nakamura",
      "character": "Satoru Gojou (voice)",
      "profilePath": "/assets/media/cast/yuuichi-nakamura-a61e757db0c9.png"
    },
    {
      "id": 106787,
      "name": "Asami Seto",
      "character": "Nobara Kugisaki (voice)",
      "profilePath": "/assets/media/cast/asami-seto-01135d14da55.jpg"
    },
    {
      "id": 95079,
      "name": "Takahiro Sakurai",
      "character": "Suguru Getou (voice)",
      "profilePath": "/assets/media/cast/takahiro-sakurai-614304c3aec9.jpg"
    },
    {
      "id": 95095,
      "name": "Junichi Suwabe",
      "character": "Sukuna (voice)",
      "profilePath": "/assets/media/cast/junichi-suwabe-dc2bd1b0f46c.png"
    },
    {
      "id": 105989,
      "name": "Nobunaga Shimazaki",
      "character": "Mahito (voice)",
      "profilePath": "/assets/media/cast/nobunaga-shimazaki-bacd3a83532e.jpg"
    },
    {
      "id": 95591,
      "name": "Kenjirou Tsuda",
      "character": "Kento Nanami (voice)",
      "profilePath": "/assets/media/cast/kenjirou-tsuda-dce472fcc29b.jpg"
    }
  ],
  "tv:45790": [
    {
      "id": 95237,
      "name": "Juurouta Kosugi",
      "character": "Joutarou Kuujou (voice)",
      "profilePath": "/assets/media/cast/juurouta-kosugi-49c67db67aba.png"
    },
    {
      "id": 104212,
      "name": "Nobuo Tanaka",
      "character": "Dio Brando (voice)",
      "profilePath": "/assets/media/cast/nobuo-tanaka-bb3cab51cadb.jpg"
    },
    {
      "id": 95921,
      "name": "Katsuji Mori",
      "character": "Jean-Pierre Polnareff (voice)",
      "profilePath": "/assets/media/cast/katsuji-mori-97007be1cd39.jpg"
    },
    {
      "id": 95974,
      "name": "Chikao Ootsuka",
      "character": "Joseph Joestar (voice)",
      "profilePath": "/assets/media/cast/chikao-ootsuka-ed7437646a08.png"
    },
    {
      "id": 95572,
      "name": "Hirotaka Suzuoki",
      "character": "Noriaki Kakyouin (voice)",
      "profilePath": "/assets/media/cast/hirotaka-suzuoki-3e4a4b403172.jpg"
    },
    {
      "id": 95339,
      "name": "Kiyoshi Kobayashi",
      "character": "Mohammed Avdol (voice)",
      "profilePath": "/assets/media/cast/kiyoshi-kobayashi-63b5b0a14c0b.png"
    },
    {
      "id": 102235,
      "name": "Ryouko Kinomiya",
      "character": "Suzie Q (voice)",
      "profilePath": "/assets/media/cast/ryouko-kinomiya-8323e8b1a272.png"
    },
    {
      "id": 95138,
      "name": "Kenji Utsumi",
      "character": "Daniel D'Arby (voice)",
      "profilePath": "/assets/media/cast/kenji-utsumi-3111ec9c12cd.png"
    }
  ],
  "tv:12971": [
    {
      "id": 95557,
      "name": "Masako Nozawa",
      "character": "Gokuu Son (voice)",
      "profilePath": "/assets/media/cast/masako-nozawa-4a07b0e38acd.png"
    },
    {
      "id": 95518,
      "name": "Ryou Horikawa",
      "character": "Vegeta (voice)",
      "profilePath": "/assets/media/cast/ryou-horikawa-a5cc72e0eb05.png"
    },
    {
      "id": 95673,
      "name": "Toshio Furukawa",
      "character": "Piccolo (voice)",
      "profilePath": "/assets/media/cast/toshio-furukawa-c3c592007d9a.png"
    },
    {
      "id": 95075,
      "name": "Mayumi Tanaka",
      "character": "Kuririn (voice)",
      "profilePath": "/assets/media/cast/mayumi-tanaka-27bdfc2e5ca1.png"
    },
    {
      "id": 95674,
      "name": "Naoko Watanabe",
      "character": "Pu'ar (voice)",
      "profilePath": "/assets/media/cast/naoko-watanabe-b1a1fb2590c6.jpg"
    },
    {
      "id": 95354,
      "name": "Hiromi Tsuru",
      "character": "Bulma (voice)",
      "profilePath": "/assets/media/cast/hiromi-tsuru-c0a9ae4581bf.jpg"
    },
    {
      "id": 95906,
      "name": "Kouzou Shioya",
      "character": "Majin Boo (voice)",
      "profilePath": "/assets/media/cast/kouzou-shioya-2234c9ae0cc5.png"
    },
    {
      "id": 95744,
      "name": "Daisuke Gouri",
      "character": "Gyuumaou (voice)",
      "profilePath": "/assets/media/cast/daisuke-gouri-29c6279c41d5.jpg"
    }
  ],
  "tv:46260": [
    {
      "id": 95015,
      "name": "Junko Takeuchi",
      "character": "Naruto Uzumaki (voice)",
      "profilePath": "/assets/media/cast/junko-takeuchi-3848850f3770.png"
    },
    {
      "id": 95016,
      "name": "Noriaki Sugiyama",
      "character": "Sasuke Uchiha (voice)",
      "profilePath": "/assets/media/cast/noriaki-sugiyama-94047a2080ce.png"
    },
    {
      "id": 95021,
      "name": "Kazuhiko Inoue",
      "character": "Kakashi Hatake (voice)",
      "profilePath": "/assets/media/cast/kazuhiko-inoue-fedc2c87d9b3.png"
    },
    {
      "id": 95300,
      "name": "Chie Nakamura",
      "character": "Sakura Haruno (voice)",
      "profilePath": "/assets/media/cast/chie-nakamura-d3160cb1e008.png"
    },
    {
      "id": 95412,
      "name": "Hideo Ishikawa",
      "character": "Itachi Uchiha (voice)",
      "profilePath": "/assets/media/cast/hideo-ishikawa-d994855c49b6.png"
    },
    {
      "id": 95143,
      "name": "Youichi Masukawa",
      "character": "Rock Lee (voice)",
      "profilePath": "/assets/media/cast/youichi-masukawa-8c2ad5bf0b9d.jpg"
    },
    {
      "id": 95179,
      "name": "Masashi Ebara",
      "character": "Guy Might (voice)",
      "profilePath": "/assets/media/cast/masashi-ebara-612240a3739c.png"
    },
    {
      "id": 95357,
      "name": "Unshou Ishizuka",
      "character": "Zabuza Momochi (voice)",
      "profilePath": "/assets/media/cast/unshou-ishizuka-9062067b8d08.png"
    }
  ],
  "tv:220542": [
    {
      "id": 101686,
      "name": "Aoi Yuuki",
      "character": "Maomao (voice)",
      "profilePath": "/assets/media/cast/aoi-yuuki-473617ff3588.png"
    },
    {
      "id": 128426,
      "name": "Takeo Ootsuka",
      "character": "Jinshi (voice)",
      "profilePath": "/assets/media/cast/takeo-ootsuka-b7c9ddea3eef.png"
    },
    {
      "id": 112215,
      "name": "Atsumi Tanezaki",
      "character": "Gyokuyou (voice)",
      "profilePath": "/assets/media/cast/atsumi-tanezaki-b4b744323d0e.jpg"
    },
    {
      "id": 119822,
      "name": "Hina Kino",
      "character": "Riishu (voice)",
      "profilePath": "/assets/media/cast/hina-kino-a94447a82931.jpg"
    },
    {
      "id": 95428,
      "name": "Yuuko Kaida",
      "character": "Aaduo (voice)",
      "profilePath": "/assets/media/cast/yuuko-kaida-3276c85bc61d.png"
    },
    {
      "id": 95020,
      "name": "Katsuyuki Konishi",
      "character": "Gaoshun (voice)",
      "profilePath": "/assets/media/cast/katsuyuki-konishi-abc0f7bc75a9.png"
    },
    {
      "id": 95144,
      "name": "Megumi Toyoguchi",
      "character": "Hongniang (voice)",
      "profilePath": "/assets/media/cast/megumi-toyoguchi-4c364b800b7f.jpg"
    },
    {
      "id": 95070,
      "name": "Ami Koshimizu",
      "character": "Pairin (voice)",
      "profilePath": "/assets/media/cast/ami-koshimizu-6eceb4d2244c.png"
    }
  ],
  "movie:378064": [
    {
      "id": 95869,
      "name": "Saori Hayami",
      "character": "Shouko Nishimiya (voice)",
      "profilePath": "/assets/media/cast/saori-hayami-e28c1f084d03.png"
    },
    {
      "id": 133096,
      "name": "Mayu Matsuoka",
      "character": "Shouya Ishida (voice)",
      "profilePath": "/assets/media/cast/mayu-matsuoka-1a2bcede80ea.png"
    },
    {
      "id": 114854,
      "name": "Yuuki Kaneko",
      "character": "Naoka Ueno (voice)",
      "profilePath": "/assets/media/cast/yuuki-kaneko-a5f0dc053a82.png"
    },
    {
      "id": 101686,
      "name": "Aoi Yuuki",
      "character": "Yuzuru Nishimiya (voice)",
      "profilePath": "/assets/media/cast/aoi-yuuki-473617ff3588.png"
    },
    {
      "id": 95003,
      "name": "Satsuki Yukino",
      "character": "Miyako Ishida (voice)",
      "profilePath": "/assets/media/cast/satsuki-yukino-9ad10de66c8d.png"
    },
    {
      "id": 124032,
      "name": "Erena Kamata",
      "character": "Maria Ishida (voice)",
      "profilePath": "/assets/media/cast/erena-kamata-3ae84b8b1ebc.jpg"
    },
    {
      "id": 107961,
      "name": "Megumi Han",
      "character": "Miki Kawai (voice)",
      "profilePath": "/assets/media/cast/megumi-han-a4ba171a725a.jpg"
    },
    {
      "id": 95600,
      "name": "Toshiyuki Toyonaga",
      "character": "Satoshi Mashiba (voice)",
      "profilePath": "/assets/media/cast/toshiyuki-toyonaga-0f5b4a81289b.png"
    }
  ],
  "movie:149": [
    {
      "id": 95399,
      "name": "Mitsuo Iwata",
      "character": "Shoutarou Kaneda (voice)",
      "profilePath": "/assets/media/cast/mitsuo-iwata-c28a9de05a11.jpg"
    },
    {
      "id": 95286,
      "name": "Nozomu Sasaki",
      "character": "Tetsuo Shima (voice)",
      "profilePath": "/assets/media/cast/nozomu-sasaki-2966c226ef10.png"
    },
    {
      "id": 95571,
      "name": "Mami Koyama",
      "character": "Kei (voice)",
      "profilePath": "/assets/media/cast/mami-koyama-fead118d6e3f.png"
    },
    {
      "id": 96252,
      "name": "Tarou Ishida",
      "character": "Shikishima Taisa (voice)",
      "profilePath": "/assets/media/cast/tarou-ishida-67a56ac993c8.jpg"
    },
    {
      "id": 95639,
      "name": "Yuriko Fuchizaki",
      "character": "Kaori (voice)",
      "profilePath": "/assets/media/cast/yuriko-fuchizaki-8cff66fe096b.png"
    },
    {
      "id": 100795,
      "name": "Masato Hirano",
      "character": "Resistance Member (voice)",
      "profilePath": "/assets/media/cast/masato-hirano-6a8da2d0bd74.png"
    },
    {
      "id": 103765,
      "name": "Masaaki Ookura",
      "character": "Yamagata (voice)",
      "profilePath": "/assets/media/cast/masaaki-ookura-6b28fbb939c6.png"
    },
    {
      "id": 95134,
      "name": "Takeshi Kusao",
      "character": "Kai (voice)",
      "profilePath": "/assets/media/cast/takeshi-kusao-30e015b20033.png"
    }
  ],
  "movie:10515": [
    {
      "id": 96449,
      "name": "Keiko Yokozawa",
      "character": "Sheeta (voice)",
      "profilePath": "/assets/media/cast/keiko-yokozawa-73d72fda1d6b.jpg"
    },
    {
      "id": 95075,
      "name": "Mayumi Tanaka",
      "character": "Pazu (voice)",
      "profilePath": "/assets/media/cast/mayumi-tanaka-27bdfc2e5ca1.png"
    },
    {
      "id": 96450,
      "name": "Kotoe Hatsui",
      "character": "Dola (voice)",
      "profilePath": "/assets/media/cast/kotoe-hatsui-36cdf3169c29.jpg"
    },
    {
      "id": 106296,
      "name": "Minori Terada",
      "character": "Muska (voice)",
      "profilePath": "/assets/media/cast/minori-terada-497c2282d3f9.jpg"
    },
    {
      "id": 101730,
      "name": "Ichirou Nagai",
      "character": "Mouro Shougun (voice)",
      "profilePath": "/assets/media/cast/ichirou-nagai-f066ee35f145.jpg"
    },
    {
      "id": 115965,
      "name": "Takuzou Kamiyama",
      "character": "Charles (voice)",
      "profilePath": "/assets/media/cast/takuzou-kamiyama-b8e7215f29df.jpg"
    },
    {
      "id": 96245,
      "name": "Yoshito Yasuhara",
      "character": "Lui (voice)",
      "profilePath": "/assets/media/cast/yoshito-yasuhara-16a0166cb228.jpg"
    },
    {
      "id": 170385,
      "name": "Fujio Tokita",
      "character": "Pom Jii-san (voice)",
      "profilePath": "/assets/media/cast/fujio-tokita-0c11d9e29d09.jpg"
    }
  ],
  "movie:635302": [
    {
      "id": 111635,
      "name": "Natsuki Hanae",
      "character": "Tanjirou Kamado (voice)",
      "profilePath": "/assets/media/cast/natsuki-hanae-fa715e87e0ac.png"
    },
    {
      "id": 119722,
      "name": "Akari Kitou",
      "character": "Nezuko Kamado (voice)",
      "profilePath": "/assets/media/cast/akari-kitou-917ec6b93584.jpg"
    },
    {
      "id": 106817,
      "name": "Yoshitsugu Matsuoka",
      "character": "Inosuke Hashibira (voice)",
      "profilePath": "/assets/media/cast/yoshitsugu-matsuoka-f27ff89d5acf.png"
    },
    {
      "id": 95356,
      "name": "Hiro Shimono",
      "character": "Zenitsu Agatsuma (voice)",
      "profilePath": "/assets/media/cast/hiro-shimono-fb434a1a239e.png"
    },
    {
      "id": 95655,
      "name": "Mariya Ise",
      "character": "Kyoujurou Rengoku (voice)",
      "profilePath": "/assets/media/cast/mariya-ise-152b01360746.png"
    },
    {
      "id": 95183,
      "name": "Daisuke Hirakawa",
      "character": "Enmu (voice)",
      "profilePath": "/assets/media/cast/daisuke-hirakawa-e3c1c9202e54.png"
    },
    {
      "id": 95079,
      "name": "Takahiro Sakurai",
      "character": "Giyuu Tomioka (voice)",
      "profilePath": "/assets/media/cast/takahiro-sakurai-614304c3aec9.jpg"
    },
    {
      "id": 95869,
      "name": "Saori Hayami",
      "character": "Shinobu Kochou (voice)",
      "profilePath": "/assets/media/cast/saori-hayami-e28c1f084d03.png"
    }
  ],
  "movie:9323": [
    {
      "id": 95100,
      "name": "Atsuko Tanaka",
      "character": "Motoko Kusanagi (voice)",
      "profilePath": "/assets/media/cast/atsuko-tanaka-698f81d1e8bb.png"
    },
    {
      "id": 95146,
      "name": "Akio Ootsuka",
      "character": "Batou (voice)",
      "profilePath": "/assets/media/cast/akio-ootsuka-595234935417.jpg"
    },
    {
      "id": 95011,
      "name": "Kouichi Yamadera",
      "character": "Togusa (voice)",
      "profilePath": "/assets/media/cast/kouichi-yamadera-3893b30a9890.png"
    },
    {
      "id": 102260,
      "name": "Yutaka Nakano",
      "character": "Ishikawa (voice)",
      "profilePath": "/assets/media/cast/yutaka-nakano-267c96795044.jpg"
    },
    {
      "id": 95892,
      "name": "Tamio Ooki",
      "character": "Daisuke Aramaki (voice)",
      "profilePath": "/assets/media/cast/tamio-ooki-dde587252cd1.jpg"
    },
    {
      "id": 95761,
      "name": "Tesshou Genda",
      "character": "Nakamura Buchou (voice)",
      "profilePath": "/assets/media/cast/tesshou-genda-13bb14944220.png"
    },
    {
      "id": 96485,
      "name": "Iemasa Kayumi",
      "character": "Ningyoutsukai (voice)",
      "profilePath": "/assets/media/cast/iemasa-kayumi-d651b5231f8c.jpg"
    },
    {
      "id": 95877,
      "name": "Masato Yamanouchi",
      "character": "Gaimu Daijin (voice)",
      "profilePath": "/assets/media/cast/masato-yamanouchi-ad171094d0cd.jpg"
    }
  ],
  "movie:12477": [
    {
      "id": 101976,
      "name": "Tsutomu Tatsumi",
      "character": "Seita (voice)",
      "profilePath": "/assets/media/cast/tsutomu-tatsumi-99282d1eaf4c.png"
    },
    {
      "id": 115044,
      "name": "Ayano Shiraishi",
      "character": "Setsuko (voice)",
      "profilePath": "/assets/media/cast/ayano-shiraishi-bd3f1d2f041c.jpg"
    },
    {
      "id": 133874,
      "name": "Yoshiko  Shinohara",
      "character": "Seita Setsuko no Haha (voice)",
      "profilePath": "/assets/media/cast/yoshiko-shinohara-300ab08cb8d8.png"
    },
    {
      "id": 201492,
      "name": "Hiroshi Kawaguchi",
      "character": "Isha (voice)",
      "profilePath": "/assets/media/cast/hiroshi-kawaguchi-2398c5b2a8e3.jpg"
    }
  ],
  "movie:4935": [
    {
      "id": 96137,
      "name": "Takuya Kimura",
      "character": "Howl (voice)",
      "profilePath": "/assets/media/cast/takuya-kimura-241b0bf5ba3f.jpg"
    },
    {
      "id": 96056,
      "name": "Chieko Baishou",
      "character": "Sophie Hatter (voice)",
      "profilePath": "/assets/media/cast/chieko-baishou-1c1ee8468664.png"
    },
    {
      "id": 95947,
      "name": "Ryuunosuke Kamiki",
      "character": "Markl (voice)",
      "profilePath": "/assets/media/cast/ryuunosuke-kamiki-967eb4fd91b4.png"
    },
    {
      "id": 96134,
      "name": "Akihiro Miwa",
      "character": "Arechi no Majo (voice)",
      "profilePath": "/assets/media/cast/akihiro-miwa-bdbdb912886f.jpg"
    },
    {
      "id": 95948,
      "name": "You Oizumi",
      "character": "Kakashi no Kabu (voice)",
      "profilePath": "/assets/media/cast/you-oizumi-48f6ac9e152b.png"
    },
    {
      "id": 96135,
      "name": "Tatsuya Gashuin",
      "character": "Calcifer (voice)",
      "profilePath": "/assets/media/cast/tatsuya-gashuin-ca5fb8de907b.jpg"
    },
    {
      "id": 100135,
      "name": "Daijiro Harada",
      "character": "Heen (voice)",
      "profilePath": "/assets/media/cast/daijiro-harada-46c165a15cec.png"
    },
    {
      "id": 95146,
      "name": "Akio Ootsuka",
      "character": "Kokuou (voice)",
      "profilePath": "/assets/media/cast/akio-ootsuka-595234935417.jpg"
    }
  ],
  "tv:9537": [
    {
      "id": 95248,
      "name": "Kumiko Watanabe",
      "character": "Midori Imaji (voice)",
      "profilePath": "/assets/media/cast/kumiko-watanabe-2fe41b70a27b.jpg"
    },
    {
      "id": 95152,
      "name": "Fumiko Orikasa",
      "character": "Mikan Tachibana (voice)",
      "profilePath": "/assets/media/cast/fumiko-orikasa-b98b26ff12d6.jpg"
    },
    {
      "id": 95278,
      "name": "Daisuke Sakaguchi",
      "character": "Yuzuhiko Tachibana (voice)",
      "profilePath": "/assets/media/cast/daisuke-sakaguchi-a2fbf00cc1c1.png"
    }
  ],
  "movie:16859": [
    {
      "id": 95024,
      "name": "Minami Takayama",
      "character": "Kiki (voice)",
      "profilePath": "/assets/media/cast/minami-takayama-8cca841fc323.png"
    },
    {
      "id": 96111,
      "name": "Rei Sakuma",
      "character": "Jiji (voice)",
      "profilePath": "/assets/media/cast/rei-sakuma-50475b95daf8.png"
    },
    {
      "id": 95067,
      "name": "Kappei Yamaguchi",
      "character": "Tombo Kopoli (voice)",
      "profilePath": "/assets/media/cast/kappei-yamaguchi-dc19b5c46320.png"
    },
    {
      "id": 96271,
      "name": "Keiko Toda",
      "character": "Osono (voice)",
      "profilePath": "/assets/media/cast/keiko-toda-0e822c6f6801.jpg"
    },
    {
      "id": 113009,
      "name": "Haruko Katou",
      "character": "Roufujin (voice)",
      "profilePath": "/assets/media/cast/haruko-katou-4b371f58a059.jpg"
    },
    {
      "id": 107611,
      "name": "Hiroko Seki",
      "character": "Bertha (voice)",
      "profilePath": "/assets/media/cast/hiroko-seki-500b5540d5ac.jpg"
    },
    {
      "id": 101204,
      "name": "Mieko Nobusawa",
      "character": "Kokiri (voice)",
      "profilePath": "/assets/media/cast/mieko-nobusawa-6590b16b39a0.jpg"
    }
  ],
  "movie:33320": [
    {
      "id": 95726,
      "name": "Shouzou Iizuka",
      "character": "Genya Tachibana (voice)",
      "profilePath": "/assets/media/cast/shouzou-iizuka-cbbbb8b54cc8.png"
    },
    {
      "id": 95173,
      "name": "Masaya Onosaka",
      "character": "Kyouji Ida (voice)",
      "profilePath": "/assets/media/cast/masaya-onosaka-182997c9817b.png"
    },
    {
      "id": 107727,
      "name": "Miyoko Shouji",
      "character": "Chiyoko Fujiwara (voice)",
      "profilePath": "/assets/media/cast/miyoko-shouji-dc2abe41c5b1.png"
    },
    {
      "id": 96664,
      "name": "Shouko Tsuda",
      "character": "Eiko Shimao (voice)",
      "profilePath": "/assets/media/cast/shouko-tsuda-c0ff4eb04e9f.jpg"
    },
    {
      "id": 95011,
      "name": "Kouichi Yamadera",
      "character": "Kagi no Kimi (voice)",
      "profilePath": "/assets/media/cast/kouichi-yamadera-3893b30a9890.png"
    },
    {
      "id": 96566,
      "name": "Masane Tsukayama",
      "character": "Kizu no Otoko (voice)",
      "profilePath": "/assets/media/cast/masane-tsukayama-122f13d333bf.png"
    },
    {
      "id": 95927,
      "name": "Hisako Kyouda",
      "character": "Chiyoko Haha (voice)",
      "profilePath": "/assets/media/cast/hisako-kyouda-44367cbbf4a8.png"
    }
  ],
  "movie:8392": [
    {
      "id": 95181,
      "name": "Noriko Hidaka",
      "character": "Satsuki Kusakabe (voice)",
      "profilePath": "/assets/media/cast/noriko-hidaka-c70798fe48f4.png"
    },
    {
      "id": 95387,
      "name": "Chika Sakamoto",
      "character": "Mei Kusakabe (voice)",
      "profilePath": "/assets/media/cast/chika-sakamoto-9777c21c3ebe.png"
    },
    {
      "id": 96161,
      "name": "Hitoshi Takagi",
      "character": "Totoro (voice)",
      "profilePath": "/assets/media/cast/hitoshi-takagi-aa85be52a110.png"
    },
    {
      "id": 116227,
      "name": "Toshiyuki Amagasa",
      "character": "Kanta Oogaki (voice)",
      "profilePath": "/assets/media/cast/maiko-yoshiyama-c177c9fadb50.jpg"
    },
    {
      "id": 102509,
      "name": "Shigesato Itoi",
      "character": "Tatsuo Kusakabe (voice)",
      "profilePath": "/assets/media/cast/shigesato-itoi-fdff84c2a31e.png"
    },
    {
      "id": 95425,
      "name": "Sumi Shimamoto",
      "character": "Yasuko Kusakabe (voice)",
      "profilePath": "/assets/media/cast/sumi-shimamoto-460c2a8a6855.png"
    },
    {
      "id": 170381,
      "name": "Tanie Kitabayashi",
      "character": "Kanta no Obaa-chan (voice)",
      "profilePath": "/assets/media/cast/tanie-kitabayashi-2d14968b6cb8.jpg"
    }
  ],
  "movie:4977": [
    {
      "id": 95014,
      "name": "Megumi Hayashibara",
      "character": "Paprika (voice)",
      "profilePath": "/assets/media/cast/megumi-hayashibara-ecc354214c15.png"
    },
    {
      "id": 95326,
      "name": "Tooru Furuya",
      "character": "Kousaku Tokita (voice)",
      "profilePath": "/assets/media/cast/tooru-furuya-5cede7bf5c39.png"
    },
    {
      "id": 95146,
      "name": "Akio Ootsuka",
      "character": "Toshimi Konakawa (voice)",
      "profilePath": "/assets/media/cast/akio-ootsuka-595234935417.jpg"
    },
    {
      "id": 95325,
      "name": "Katsunosuke Hori",
      "character": "Toratarou Shima (voice)",
      "profilePath": "/assets/media/cast/katsunosuke-hori-582ffcad31d6.jpg"
    },
    {
      "id": 95978,
      "name": "Toru Emori",
      "character": "Seijirou Inui (voice)",
      "profilePath": "/assets/media/cast/toru-emori-0d4b5381a3f4.jpg"
    },
    {
      "id": 95278,
      "name": "Daisuke Sakaguchi",
      "character": "Kei Himuro (voice)",
      "profilePath": "/assets/media/cast/daisuke-sakaguchi-a2fbf00cc1c1.png"
    },
    {
      "id": 95011,
      "name": "Kouichi Yamadera",
      "character": "Morio Osanai (voice)",
      "profilePath": "/assets/media/cast/kouichi-yamadera-3893b30a9890.png"
    }
  ],
  "movie:10494": [
    {
      "id": 95289,
      "name": "Junko Iwao",
      "character": "Mima Kirigoe (voice)",
      "profilePath": "/assets/media/cast/junko-iwao-1f8dcd5cf39b.png"
    },
    {
      "id": 95678,
      "name": "Rica Matsumoto",
      "character": "Rumi Hidaka (voice)",
      "profilePath": "/assets/media/cast/rica-matsumoto-0d7cfb4fcdd8.png"
    },
    {
      "id": 103765,
      "name": "Masaaki Ookura",
      "character": "Uchida (voice)",
      "profilePath": "/assets/media/cast/masaaki-ookura-6b28fbb939c6.png"
    },
    {
      "id": 95724,
      "name": "Shiho Niiyama",
      "character": "Rei (voice)",
      "profilePath": "/assets/media/cast/shiho-niiyama-5bd343fd7099.jpg"
    },
    {
      "id": 95179,
      "name": "Masashi Ebara",
      "character": "Murano (voice)",
      "profilePath": "/assets/media/cast/masashi-ebara-612240a3739c.png"
    },
    {
      "id": 95634,
      "name": "Yousuke Akimoto",
      "character": "Tejima (voice)",
      "profilePath": "/assets/media/cast/yousuke-akimoto-f0aa46439ae2.jpg"
    },
    {
      "id": 96027,
      "name": "Hideyuki Hori",
      "character": "Sakuragi (voice)",
      "profilePath": "/assets/media/cast/hideyuki-hori-b127289483c8.png"
    },
    {
      "id": 95583,
      "name": "Akio Suyama",
      "character": "Takashi Doi (voice)",
      "profilePath": "/assets/media/cast/akio-suyama-9b58d406b5bc.jpg"
    }
  ],
  "movie:12429": [
    {
      "id": 101182,
      "name": "Yuria Kouzuki",
      "character": "Ponyo (voice)",
      "profilePath": "/assets/media/cast/yuria-kouzuki-241b19658b86.jpg"
    },
    {
      "id": 116801,
      "name": "Hiroki Doi",
      "character": "Sousuke (voice)",
      "profilePath": "/assets/media/cast/hiroki-doi-7c4b913cfcce.png"
    },
    {
      "id": 143804,
      "name": "George Tokoro",
      "character": "Fujimoto (voice)",
      "profilePath": "/assets/media/cast/george-tokoro-a1a6507e530b.png"
    },
    {
      "id": 156681,
      "name": "Tomoko Yamaguchi",
      "character": "Lisa (voice)",
      "profilePath": "/assets/media/cast/tomoko-yamaguchi-e1b8a7e8f1c5.jpg"
    },
    {
      "id": 111773,
      "name": "Yuuki Amami",
      "character": "Gran Mamare (voice)",
      "profilePath": "/assets/media/cast/yuuki-amami-256f27057671.jpg"
    },
    {
      "id": 156685,
      "name": "Kazushige Nagashima",
      "character": "Kouichi (voice)",
      "profilePath": "/assets/media/cast/maiko-yoshiyama-c177c9fadb50.jpg"
    },
    {
      "id": 156684,
      "name": "Tomoko Naraoka",
      "character": "Yoshie (voice)",
      "profilePath": "/assets/media/cast/tomoko-naraoka-25e798c42496.png"
    },
    {
      "id": 105177,
      "name": "Nozomi Oohashi",
      "character": "Karen  (voice)",
      "profilePath": "/assets/media/cast/nozomi-oohashi-3289334324bf.jpg"
    }
  ],
  "movie:128": [
    {
      "id": 95641,
      "name": "Yuriko Ishida",
      "character": "San (voice)",
      "profilePath": "/assets/media/cast/yuriko-ishida-703e09ab1cfc.jpg"
    },
    {
      "id": 95951,
      "name": "Youji Matsuda",
      "character": "Ashitaka (voice)",
      "profilePath": "/assets/media/cast/youji-matsuda-5d84d0ad60aa.jpg"
    },
    {
      "id": 95950,
      "name": "Yuko Tanaka",
      "character": "Eboshi Gozen (voice)",
      "profilePath": "/assets/media/cast/yuko-tanaka-f7c70e6e7ff7.png"
    },
    {
      "id": 95949,
      "name": "Kaoru Kobayashi",
      "character": "Bou Jiko (voice)",
      "profilePath": "/assets/media/cast/kaoru-kobayashi-57caa0b51201.png"
    },
    {
      "id": 96134,
      "name": "Akihiro Miwa",
      "character": "Moro no Kimi (voice)",
      "profilePath": "/assets/media/cast/akihiro-miwa-bdbdb912886f.jpg"
    },
    {
      "id": 95425,
      "name": "Sumi Shimamoto",
      "character": "Toki (voice)",
      "profilePath": "/assets/media/cast/sumi-shimamoto-460c2a8a6855.png"
    },
    {
      "id": 105208,
      "name": "Hisaya Morishige",
      "character": "Okkotonushi (voice)",
      "profilePath": "/assets/media/cast/hisaya-morishige-a68876932334.png"
    },
    {
      "id": 105209,
      "name": "Tsunehiko Kamijou",
      "character": "Gonza (voice)",
      "profilePath": "/assets/media/cast/tsunehiko-kamijou-14826bb7bb9b.jpg"
    }
  ],
  "movie:71883": [
    {
      "id": 96011,
      "name": "Yuu Aoi",
      "character": "Sonoshee McLaren (voice)",
      "profilePath": "/assets/media/cast/yuu-aoi-00c74a3ce036.png"
    },
    {
      "id": 96137,
      "name": "Takuya Kimura",
      "character": "JP (voice)",
      "profilePath": "/assets/media/cast/takuya-kimura-241b0bf5ba3f.jpg"
    },
    {
      "id": 101372,
      "name": "Kanji Tsuda",
      "character": "Travastila Anister (voice)",
      "profilePath": "/assets/media/cast/kanji-tsuda-3990caeee644.png"
    },
    {
      "id": 115342,
      "name": "Yoshiyuki Morishita",
      "character": "Shinkai (voice)",
      "profilePath": "/assets/media/cast/yoshiyuki-morishita-bbbb9c4646e0.jpg"
    },
    {
      "id": 102104,
      "name": "Tadanobu Sato",
      "character": "Frisbee (voice)",
      "profilePath": "/assets/media/cast/tadanobu-sato-1dfce2bbb534.jpg"
    },
    {
      "id": 159358,
      "name": "Akane Sakai",
      "character": "Boiboi (voice)",
      "profilePath": "/assets/media/cast/akane-sakai-4a6058fff7a2.png"
    },
    {
      "id": 160560,
      "name": "AKEMI",
      "character": "Bosbos (voice)",
      "profilePath": "/assets/media/cast/akemi-ab34cdb8e8cc.png"
    },
    {
      "id": 96135,
      "name": "Tatsuya Gashuin",
      "character": "Lynchman (voice)",
      "profilePath": "/assets/media/cast/tatsuya-gashuin-ca5fb8de907b.jpg"
    }
  ],
  "movie:129": [
    {
      "id": 95772,
      "name": "Rumi Hiiragi",
      "character": "Chihiro Ogino (voice)",
      "profilePath": "/assets/media/cast/rumi-hiiragi-1af3635d4dea.png"
    },
    {
      "id": 95088,
      "name": "Miyu Irino",
      "character": "Haku (voice)",
      "profilePath": "/assets/media/cast/miyu-irino-1e4b4ea38070.png"
    },
    {
      "id": 95946,
      "name": "Mari Natsuki",
      "character": "Yubaba (voice)",
      "profilePath": "/assets/media/cast/mari-natsuki-d3dacd9a7e74.png"
    },
    {
      "id": 101205,
      "name": "Yumi Tamai",
      "character": "Rin (voice)",
      "profilePath": "/assets/media/cast/yumi-tamai-8a0d7ab66a7c.jpg"
    },
    {
      "id": 96135,
      "name": "Tatsuya Gashuin",
      "character": "Kaonashi (voice)",
      "profilePath": "/assets/media/cast/tatsuya-gashuin-ca5fb8de907b.jpg"
    },
    {
      "id": 96263,
      "name": "Takashi Naitou",
      "character": "Akio Ogino (voice)",
      "profilePath": "/assets/media/cast/takashi-naitou-f491a03dd585.jpg"
    },
    {
      "id": 96264,
      "name": "Yasuko Sawaguchi",
      "character": "Yuuko Ogino (voice)",
      "profilePath": "/assets/media/cast/yasuko-sawaguchi-45f9a941b58c.jpg"
    },
    {
      "id": 96265,
      "name": "Bunta Sugawara",
      "character": "Kamajii (voice)",
      "profilePath": "/assets/media/cast/bunta-sugawara-cf46628b67ff.png"
    }
  ],
  "movie:916224": [
    {
      "id": 315399,
      "name": "Akari Miura",
      "character": "Suzume Iwato (voice)",
      "profilePath": "/assets/media/cast/akari-miura-c616f7379a0c.png"
    },
    {
      "id": 286953,
      "name": "Hokuto Matsumura",
      "character": "Souta Munakata (voice)",
      "profilePath": "/assets/media/cast/hokuto-matsumura-8b10ee3b63b4.png"
    },
    {
      "id": 302562,
      "name": "An Yamane",
      "character": "Daijin (voice)",
      "profilePath": "/assets/media/cast/an-yamane-ec67bd82fb62.png"
    },
    {
      "id": 265919,
      "name": "Eri Fukatsu",
      "character": "Tamaki Iwato (voice)",
      "profilePath": "/assets/media/cast/eri-fukatsu-4e11208b7798.png"
    },
    {
      "id": 135607,
      "name": "Shouta Sometani",
      "character": "Minoru Okabe (voice)",
      "profilePath": "/assets/media/cast/shouta-sometani-b2b6654fbb54.png"
    },
    {
      "id": 149679,
      "name": "Sairi Itou",
      "character": "Rumi Ninomiya (voice)",
      "profilePath": "/assets/media/cast/sairi-itou-fde7388cd7a3.png"
    },
    {
      "id": 288388,
      "name": "Kotone Hanase",
      "character": "Chika Amabe (voice)",
      "profilePath": "/assets/media/cast/kotone-hanase-d3acc5f5deaa.png"
    },
    {
      "id": 95185,
      "name": "Kana Hanazawa",
      "character": "Tsubame Iwato (voice)",
      "profilePath": "/assets/media/cast/kana-hanazawa-73ac3dc3bc1d.png"
    }
  ],
  "movie:508883": [
    {
      "id": 124185,
      "name": "Masaki Suda",
      "character": "Aosagi (voice)",
      "profilePath": "/assets/media/cast/masaki-suda-7b70d6bceab4.png"
    },
    {
      "id": 310140,
      "name": "Souma Santoki",
      "character": "Mahito Maki (voice)",
      "profilePath": "/assets/media/cast/souma-santoki-7edaa9cb1a9b.png"
    },
    {
      "id": 100900,
      "name": "Kou Shibasaki",
      "character": "Kiriko (voice)",
      "profilePath": "/assets/media/cast/kou-shibasaki-683f6f058441.jpg"
    },
    {
      "id": 96137,
      "name": "Takuya Kimura",
      "character": "Shouichi (voice)",
      "profilePath": "/assets/media/cast/takuya-kimura-241b0bf5ba3f.jpg"
    },
    {
      "id": 95949,
      "name": "Kaoru Kobayashi",
      "character": "Rou Pelican (voice)",
      "profilePath": "/assets/media/cast/kaoru-kobayashi-57caa0b51201.png"
    },
    {
      "id": 96680,
      "name": "Keiko Takeshita",
      "character": "Izumi (voice)",
      "profilePath": "/assets/media/cast/keiko-takeshita-a2157545f9cc.png"
    },
    {
      "id": 100519,
      "name": "Jun Fubuki",
      "character": "Utako (voice)",
      "profilePath": "/assets/media/cast/jun-fubuki-66f89268fd11.png"
    },
    {
      "id": 317411,
      "name": "Shouhei Hino",
      "character": "Oooji (voice)",
      "profilePath": "/assets/media/cast/shouhei-hino-c8826f44104c.jpg"
    }
  ],
  "movie:14069": [
    {
      "id": 95758,
      "name": "Riisa Naka",
      "character": "Makoto Konno (voice)",
      "profilePath": "/assets/media/cast/riisa-naka-303b924a2167.jpg"
    },
    {
      "id": 95757,
      "name": "Takuya Ishida",
      "character": "Chiaki Mamiya (voice)",
      "profilePath": "/assets/media/cast/takuya-ishida-cf35a6340249.jpg"
    },
    {
      "id": 95755,
      "name": "Mitsutaka Itakura",
      "character": "Kousuke Tsuda (voice)",
      "profilePath": "/assets/media/cast/mitsutaka-itakura-997f6a1d02e7.jpg"
    },
    {
      "id": 101595,
      "name": "Ayami Kakiuchi",
      "character": "Yuri Hayakawa (voice)",
      "profilePath": "/assets/media/cast/ayami-kakiuchi-42299b9e5423.jpg"
    },
    {
      "id": 101597,
      "name": "Mitsuki Tanimura",
      "character": "Kaho Fujitani (voice)",
      "profilePath": "/assets/media/cast/mitsuki-tanimura-b86ea014e544.jpg"
    },
    {
      "id": 104614,
      "name": "Yuki Sekido",
      "character": "Miyuki Konno (voice)",
      "profilePath": "/assets/media/cast/yuki-sekido-cc8426ca3c50.jpg"
    },
    {
      "id": 95284,
      "name": "Fumihiko Tachiki",
      "character": "Fukushima-sensei (voice)",
      "profilePath": "/assets/media/cast/fumihiko-tachiki-15f56f9a66fb.png"
    },
    {
      "id": 104125,
      "name": "Sachie Hara",
      "character": "Kazuko Yoshiyama (voice)",
      "profilePath": "/assets/media/cast/sachie-hara-27c93d320315.png"
    }
  ],
  "movie:149871": [
    {
      "id": 119927,
      "name": "Aki Asakura",
      "character": "Kaguya-hime (voice)",
      "profilePath": "/assets/media/cast/aki-asakura-3457f7e3c3ba.png"
    },
    {
      "id": 153486,
      "name": "Kengo Koura",
      "character": "Sutemaru (voice)",
      "profilePath": "/assets/media/cast/kengo-koura-677ce5f83a40.png"
    },
    {
      "id": 241238,
      "name": "Nobuko Miyamoto",
      "character": "Ouna (voice)",
      "profilePath": "/assets/media/cast/nobuko-miyamoto-087a72bc3009.png"
    },
    {
      "id": 96038,
      "name": "Atsuko Takahata",
      "character": "Sagami (voice)",
      "profilePath": "/assets/media/cast/atsuko-takahata-ec30193f746b.jpg"
    },
    {
      "id": 187941,
      "name": "Takeo  Chii",
      "character": "Okina (voice)",
      "profilePath": "/assets/media/cast/takeo-chii-b9b9897db099.jpg"
    },
    {
      "id": 219656,
      "name": "Shinosuke Tatekawa",
      "character": "Inbe no Akita (voice)",
      "profilePath": "/assets/media/cast/shinosuke-tatekawa-ca05bdbcff52.png"
    },
    {
      "id": 241239,
      "name": "Tomoko Tabata",
      "character": "Menowarawa (voice)",
      "profilePath": "/assets/media/cast/tomoko-tabata-739fc76c73f1.png"
    },
    {
      "id": 341868,
      "name": "Nakamura Shichinosuke II",
      "character": "Mikado (voice)",
      "profilePath": "/assets/media/cast/nakamura-shichinosuke-ii-22cd501aa735.jpg"
    }
  ],
  "movie:149870": [
    {
      "id": 100111,
      "name": "Hideaki Anno",
      "character": "Jirou Horikoshi (voice)",
      "profilePath": "/assets/media/cast/hideaki-anno-24e227537942.png"
    },
    {
      "id": 117595,
      "name": "Miori Takimoto",
      "character": "Nahoko Satomi (voice)",
      "profilePath": "/assets/media/cast/miori-takimoto-a01997fba85e.jpg"
    },
    {
      "id": 105433,
      "name": "Mirai Shida",
      "character": "Kayo Horikoshi (voice)",
      "profilePath": "/assets/media/cast/mirai-shida-35c4a7fdc4ac.png"
    },
    {
      "id": 189552,
      "name": "Steve Alpert",
      "character": "Hans Castorp (voice)",
      "profilePath": "/assets/media/cast/steve-alpert-8f215a51577b.png"
    },
    {
      "id": 162476,
      "name": "Mansai Nomura II",
      "character": "Caproni (voice)",
      "profilePath": "/assets/media/cast/mansai-nomura-ii-cf6d5283b662.jpg"
    },
    {
      "id": 195967,
      "name": "Jun Kunimura",
      "character": "Hattori (voice)",
      "profilePath": "/assets/media/cast/jun-kunimura-c69528897e93.png"
    },
    {
      "id": 195968,
      "name": "Hidetoshi Nishijima",
      "character": "Kirou Honjou (voice)",
      "profilePath": "/assets/media/cast/hidetoshi-nishijima-0ee0df45e5ce.png"
    },
    {
      "id": 105210,
      "name": "Masahiko Nishimura",
      "character": "Kurokawa (voice)",
      "profilePath": "/assets/media/cast/masahiko-nishimura-06776d451976.jpg"
    }
  ],
  "movie:13398": [
    {
      "id": 95978,
      "name": "Toru Emori",
      "character": "Gin (voice)",
      "profilePath": "/assets/media/cast/toru-emori-0d4b5381a3f4.jpg"
    },
    {
      "id": 95977,
      "name": "Yoshiaki Umegaki",
      "character": "Hana (voice)",
      "profilePath": "/assets/media/cast/yoshiaki-umegaki-0675677df988.jpg"
    },
    {
      "id": 95979,
      "name": "Aya Okamoto",
      "character": "Miyuki (voice)",
      "profilePath": "/assets/media/cast/aya-okamoto-f108b77b5e2e.png"
    },
    {
      "id": 95470,
      "name": "Satomi Koorogi",
      "character": "Kiyoko (voice)",
      "profilePath": "/assets/media/cast/satomi-koorogi-3be68f0ec1ef.png"
    },
    {
      "id": 104032,
      "name": "Kyouko Terase",
      "character": "Sachiko (voice)",
      "profilePath": "/assets/media/cast/kyouko-terase-5a2dbfbbaaf6.png"
    },
    {
      "id": 95040,
      "name": "Mamiko Noto",
      "character": "Gin no Musume (voice)",
      "profilePath": "/assets/media/cast/mamiko-noto-f5cb6958f782.jpg"
    },
    {
      "id": 105677,
      "name": "Kazuaki Itou",
      "character": "Akiko Takeguchi (voice)",
      "profilePath": "/assets/media/cast/kazuaki-itou-b68acd063f0a.jpg"
    },
    {
      "id": 116061,
      "name": "Rie Shibata",
      "character": "Neko Baba (voice)",
      "profilePath": "/assets/media/cast/rie-shibata-45ae9fdc0210.png"
    }
  ],
  "movie:568160": [
    {
      "id": 139713,
      "name": "Kotarou Daigo",
      "character": "Hodaka Morishima (voice)",
      "profilePath": "/assets/media/cast/kotarou-daigo-6ce1aa4372c2.png"
    },
    {
      "id": 139712,
      "name": "Nana Mori",
      "character": "Hina Amano (voice)",
      "profilePath": "/assets/media/cast/nana-mori-164d0cad1c38.png"
    },
    {
      "id": 121515,
      "name": "Mone Kamishiraishi",
      "character": "Mitsuha Miyamizu (voice)",
      "profilePath": "/assets/media/cast/mone-kamishiraishi-39701f493a19.jpg"
    },
    {
      "id": 95947,
      "name": "Ryuunosuke Kamiki",
      "character": "Taki Tachibana (voice)",
      "profilePath": "/assets/media/cast/ryuunosuke-kamiki-967eb4fd91b4.png"
    },
    {
      "id": 139715,
      "name": "Sakura Kiryuu",
      "character": "Nagi Amano (voice)",
      "profilePath": "/assets/media/cast/sakura-kiryuu-6ce38a66a95f.png"
    },
    {
      "id": 96056,
      "name": "Chieko Baishou",
      "character": "Fumi Tachibana (voice)",
      "profilePath": "/assets/media/cast/chieko-baishou-1c1ee8468664.png"
    },
    {
      "id": 139716,
      "name": "Tsubasa Honda",
      "character": "Natsumi Suga (voice)",
      "profilePath": "/assets/media/cast/tsubasa-honda-4f3db3d08e2f.jpg"
    },
    {
      "id": 95672,
      "name": "Yuuki Kaji",
      "character": "Takai (voice)",
      "profilePath": "/assets/media/cast/yuuki-kaji-4cfc92809ecd.png"
    }
  ],
  "movie:37797": [
    {
      "id": 95769,
      "name": "Youko Honna",
      "character": "Shizuku Tsukishima (voice)",
      "profilePath": "/assets/media/cast/youko-honna-cf4e17ba84bf.png"
    },
    {
      "id": 95432,
      "name": "Issei Takahashi",
      "character": "Seiji Amasawa (voice)",
      "profilePath": "/assets/media/cast/issei-takahashi-c473ce34c72f.jpg"
    },
    {
      "id": 95433,
      "name": "Maiko Yoshiyama",
      "character": "Yuko Harada (voice)",
      "profilePath": "/assets/media/cast/maiko-yoshiyama-c177c9fadb50.jpg"
    },
    {
      "id": 143164,
      "name": "Takashi Tachibana",
      "character": "Seiya Tsukishima (voice)",
      "profilePath": "/assets/media/cast/takashi-tachibana-f4507aab7b57.jpg"
    },
    {
      "id": 143163,
      "name": "Shigeru Muroi",
      "character": "Asako Tsukishima (voice)",
      "profilePath": "/assets/media/cast/shigeru-muroi-0c4d95daa3c7.jpg"
    },
    {
      "id": 143165,
      "name": "Yorie Yamashita",
      "character": "Shiho Tsukishima (voice)",
      "profilePath": "/assets/media/cast/yorie-yamashita-84cc38627695.jpg"
    },
    {
      "id": 143161,
      "name": "Shigeru Tsuyuguchi",
      "character": "Humbert von Gikkingen Danshaku (voice)",
      "profilePath": "/assets/media/cast/shigeru-tsuyuguchi-d7ae7857d3db.jpg"
    }
  ],
  "movie:110420": [
    {
      "id": 96055,
      "name": "Aoi Miyazaki",
      "character": "Hana (voice)",
      "profilePath": "/assets/media/cast/aoi-miyazaki-b6e489d4fbd4.jpg"
    },
    {
      "id": 111545,
      "name": "Haru Kuroki",
      "character": "Yuki (voice)",
      "profilePath": "/assets/media/cast/haru-kuroki-69a759026807.jpg"
    },
    {
      "id": 112713,
      "name": "Amon Kabe",
      "character": "Ame (voice)",
      "profilePath": "/assets/media/cast/amon-kabe-13ebedeb9d0a.jpg"
    },
    {
      "id": 111541,
      "name": "Takao Osawa",
      "character": "Ookami (voice)",
      "profilePath": "/assets/media/cast/takao-osawa-ad97de2aeee8.jpg"
    },
    {
      "id": 116267,
      "name": "Takuma Hiraoka",
      "character": "Souhei Fujii (voice)",
      "profilePath": "/assets/media/cast/takuma-hiraoka-3b4d50837567.jpg"
    },
    {
      "id": 95014,
      "name": "Megumi Hayashibara",
      "character": "Souhei no Haha (voice)",
      "profilePath": "/assets/media/cast/megumi-hayashibara-ecc354214c15.png"
    },
    {
      "id": 135607,
      "name": "Shouta Sometani",
      "character": "Tanabe (voice)",
      "profilePath": "/assets/media/cast/shouta-sometani-b2b6654fbb54.png"
    },
    {
      "id": 96265,
      "name": "Bunta Sugawara",
      "character": "Nirasaki (voice)",
      "profilePath": "/assets/media/cast/bunta-sugawara-cf46628b67ff.png"
    }
  ],
  "movie:372058": [
    {
      "id": 121515,
      "name": "Mone Kamishiraishi",
      "character": "Mitsuha Miyamizu (voice)",
      "profilePath": "/assets/media/cast/mone-kamishiraishi-39701f493a19.jpg"
    },
    {
      "id": 95947,
      "name": "Ryuunosuke Kamiki",
      "character": "Taki Tachibana (voice)",
      "profilePath": "/assets/media/cast/ryuunosuke-kamiki-967eb4fd91b4.png"
    },
    {
      "id": 95185,
      "name": "Kana Hanazawa",
      "character": "Yukari Yukino (voice)",
      "profilePath": "/assets/media/cast/kana-hanazawa-73ac3dc3bc1d.png"
    },
    {
      "id": 105989,
      "name": "Nobunaga Shimazaki",
      "character": "Tsukasa Fujii (voice)",
      "profilePath": "/assets/media/cast/nobunaga-shimazaki-bacd3a83532e.jpg"
    },
    {
      "id": 121519,
      "name": "Kanon Tani",
      "character": "Yotsuha Miyamizu (voice)",
      "profilePath": "/assets/media/cast/kanon-tani-d49fa7f9a81d.jpg"
    },
    {
      "id": 107070,
      "name": "Etsuko Ichihara",
      "character": "Hitoha Miyamizu (voice)",
      "profilePath": "/assets/media/cast/etsuko-ichihara-314ce28c1a0c.jpg"
    },
    {
      "id": 101686,
      "name": "Aoi Yuuki",
      "character": "Sayaka Natori (voice)",
      "profilePath": "/assets/media/cast/aoi-yuuki-473617ff3588.png"
    },
    {
      "id": 101329,
      "name": "Masami Nagasawa",
      "character": "Miki Okudera (voice)",
      "profilePath": "/assets/media/cast/masami-nagasawa-7f49cd92c001.jpg"
    }
  ],
  "tv:45783": [
    {
      "id": 95819,
      "name": "Kenshou Ono",
      "character": "Tetsuya Kuroko (voice)",
      "profilePath": "/assets/media/cast/kenshou-ono-d1ba535d1ba3.jpg"
    },
    {
      "id": 96154,
      "name": "Yuuki Ono",
      "character": "Taiga Kagami (voice)",
      "profilePath": "/assets/media/cast/yuuki-ono-d424c02e2042.jpg"
    },
    {
      "id": 95061,
      "name": "Chiwa Saitou",
      "character": "Riko Aida (voice)",
      "profilePath": "/assets/media/cast/chiwa-saitou-862dd9e7905e.jpg"
    },
    {
      "id": 95341,
      "name": "Hirofumi Nojima",
      "character": "Shun Izuki (voice)",
      "profilePath": "/assets/media/cast/hirofumi-nojima-678c8d6b7d39.png"
    },
    {
      "id": 100626,
      "name": "Yoshimasa Hosoya",
      "character": "Junpei Hyuuga (voice)",
      "profilePath": "/assets/media/cast/yoshimasa-hosoya-f10ed38ab8ad.jpg"
    },
    {
      "id": 95371,
      "name": "Kenji Hamada",
      "character": "Teppei Kiyoshi (voice)",
      "profilePath": "/assets/media/cast/kenji-hamada-759a3dae4a2e.png"
    },
    {
      "id": 96762,
      "name": "Ryouhei Kimura",
      "character": "Ryouta Kise (voice)",
      "profilePath": "/assets/media/cast/ryouhei-kimura-6c0f9ec57bc7.jpg"
    }
  ],
  "tv:37854": [
    {
      "id": 95075,
      "name": "Mayumi Tanaka",
      "character": "Monkey D. Luffy (voice)",
      "profilePath": "/assets/media/cast/mayumi-tanaka-27bdfc2e5ca1.png"
    },
    {
      "id": 95130,
      "name": "Yuriko Yamaguchi",
      "character": "Nico Robin (voice)",
      "profilePath": "/assets/media/cast/yuriko-yamaguchi-c906dfdf288a.png"
    },
    {
      "id": 95123,
      "name": "Kazuya Nakai",
      "character": "Roronoa Zoro (voice)",
      "profilePath": "/assets/media/cast/kazuya-nakai-72615adf8a50.jpg"
    },
    {
      "id": 95131,
      "name": "Kazuki Yao",
      "character": "Franky (voice)",
      "profilePath": "/assets/media/cast/kazuki-yao-a05886bbb9ce.png"
    },
    {
      "id": 95125,
      "name": "Hiroaki Hirata",
      "character": "Sanji (voice)",
      "profilePath": "/assets/media/cast/hiroaki-hirata-d61dc4be7a7d.png"
    },
    {
      "id": 95128,
      "name": "Ikue Ootani",
      "character": "Tony Tony Chopper (voice)",
      "profilePath": "/assets/media/cast/ikue-ootani-e49dc199a8dd.png"
    },
    {
      "id": 95076,
      "name": "Akemi Okamura",
      "character": "Nami (voice)",
      "profilePath": "/assets/media/cast/akemi-okamura-a070761c94a7.png"
    },
    {
      "id": 95067,
      "name": "Kappei Yamaguchi",
      "character": "Usopp (voice)",
      "profilePath": "/assets/media/cast/kappei-yamaguchi-dc19b5c46320.png"
    }
  ],
  "tv:1429": [
    {
      "id": 95672,
      "name": "Yuuki Kaji",
      "character": "Eren Yeager (voice)",
      "profilePath": "/assets/media/cast/yuuki-kaji-4cfc92809ecd.png"
    },
    {
      "id": 100142,
      "name": "Yui Ishikawa",
      "character": "Mikasa Ackerman (voice)",
      "profilePath": "/assets/media/cast/yui-ishikawa-e1d1fcab357d.png"
    },
    {
      "id": 95158,
      "name": "Marina Inoue",
      "character": "Armin Arlert (voice)",
      "profilePath": "/assets/media/cast/marina-inoue-fd57f49f6519.jpg"
    },
    {
      "id": 95118,
      "name": "Hiroshi Kamiya",
      "character": "Levi (voice)",
      "profilePath": "/assets/media/cast/hiroshi-kamiya-50a35812eb61.png"
    },
    {
      "id": 95034,
      "name": "Yuu Kobayashi",
      "character": "Sasha Blouse (voice)",
      "profilePath": "/assets/media/cast/yuu-kobayashi-7f1642db204a.png"
    },
    {
      "id": 100626,
      "name": "Yoshimasa Hosoya",
      "character": "Reiner Braun (voice)",
      "profilePath": "/assets/media/cast/yoshimasa-hosoya-f10ed38ab8ad.jpg"
    },
    {
      "id": 95356,
      "name": "Hiro Shimono",
      "character": "Connie Springer (voice)",
      "profilePath": "/assets/media/cast/hiro-shimono-fb434a1a239e.png"
    },
    {
      "id": 110005,
      "name": "Tomohisa Hashizume",
      "character": "Bertolt Hoover (voice)",
      "profilePath": "/assets/media/cast/tomohisa-hashizume-85f01aa8ed01.png"
    }
  ],
  "tv:73223": [
    {
      "id": 118739,
      "name": "Kana Yuuki",
      "character": "Noelle Silva (voice)",
      "profilePath": "/assets/media/cast/kana-yuuki-ae77dee65804.png"
    },
    {
      "id": 105989,
      "name": "Nobunaga Shimazaki",
      "character": "Yuno (voice)",
      "profilePath": "/assets/media/cast/nobunaga-shimazaki-bacd3a83532e.jpg"
    },
    {
      "id": 123286,
      "name": "Gakuto Kajiwara",
      "character": "Asta (voice)",
      "profilePath": "/assets/media/cast/gakuto-kajiwara-620c61748b5d.png"
    },
    {
      "id": 95086,
      "name": "Jun Fukuyama",
      "character": "Finral Roulacase (voice)",
      "profilePath": "/assets/media/cast/jun-fukuyama-ed3193190f3e.png"
    },
    {
      "id": 95034,
      "name": "Yuu Kobayashi",
      "character": "Charlotte Roselei (voice)",
      "profilePath": "/assets/media/cast/yuu-kobayashi-7f1642db204a.png"
    },
    {
      "id": 95006,
      "name": "Toshiyuki Morikawa",
      "character": "Julius Novachrono (voice)",
      "profilePath": "/assets/media/cast/toshiyuki-morikawa-699861f2c374.png"
    },
    {
      "id": 95081,
      "name": "Nana Mizuki",
      "character": "Vanessa Enoteca (voice)",
      "profilePath": "/assets/media/cast/nana-mizuki-0293548ea628.png"
    },
    {
      "id": 95494,
      "name": "Takuma Terashima",
      "character": "Klaus Lunettes (voice)",
      "profilePath": "/assets/media/cast/takuma-terashima-448b2b7afdd1.png"
    }
  ],
  "tv:131041": [
    {
      "id": 220465,
      "name": "Kazuki Ura",
      "character": "Yoichi Isagi (voice)",
      "profilePath": "/assets/media/cast/kazuki-ura-30fc7ad43524.png"
    },
    {
      "id": 236528,
      "name": "Tasuku Kaito",
      "character": "Meguru Bachira (voice)",
      "profilePath": "/assets/media/cast/tasuku-kaito-9db41eb248e7.png"
    },
    {
      "id": 96154,
      "name": "Yuuki Ono",
      "character": "Rensuke Kunigami (voice)",
      "profilePath": "/assets/media/cast/yuuki-ono-d424c02e2042.jpg"
    },
    {
      "id": 113227,
      "name": "Souma Saitou",
      "character": "Hyouma Chigiri (voice)",
      "profilePath": "/assets/media/cast/souma-saitou-2078fb07137f.png"
    },
    {
      "id": 105989,
      "name": "Nobunaga Shimazaki",
      "character": "Seishirou Nagi (voice)",
      "profilePath": "/assets/media/cast/nobunaga-shimazaki-bacd3a83532e.jpg"
    },
    {
      "id": 95118,
      "name": "Hiroshi Kamiya",
      "character": "Jinpachi Ego (voice)",
      "profilePath": "/assets/media/cast/hiroshi-kamiya-50a35812eb61.png"
    },
    {
      "id": 95095,
      "name": "Junichi Suwabe",
      "character": "Shouei Barou (voice)",
      "profilePath": "/assets/media/cast/junichi-suwabe-dc2bd1b0f46c.png"
    },
    {
      "id": 119617,
      "name": "Yuuma Uchida",
      "character": "Reo Mikage (voice)",
      "profilePath": "/assets/media/cast/yuuma-uchida-4f39770ed81f.png"
    }
  ],
  "tv:70881": [
    {
      "id": 95407,
      "name": "Yuuko Sanpei",
      "character": "Boruto Uzumaki (voice)",
      "profilePath": "/assets/media/cast/yuuko-sanpei-38dd8d5e7438.png"
    },
    {
      "id": 96172,
      "name": "Kokoro Kikuchi",
      "character": "Sarada Uchiha (voice)",
      "profilePath": "/assets/media/cast/kokoro-kikuchi-5ba81657bd0e.png"
    },
    {
      "id": 106407,
      "name": "Ryuuichi Kijima",
      "character": "Mitsuki (voice)",
      "profilePath": "/assets/media/cast/ryuuichi-kijima-1f13456e1e0e.png"
    },
    {
      "id": 119617,
      "name": "Yuuma Uchida",
      "character": "Kawaki (voice)",
      "profilePath": "/assets/media/cast/yuuma-uchida-4f39770ed81f.png"
    },
    {
      "id": 95016,
      "name": "Noriaki Sugiyama",
      "character": "Sasuke Uchiha (voice)",
      "profilePath": "/assets/media/cast/noriaki-sugiyama-94047a2080ce.png"
    },
    {
      "id": 95015,
      "name": "Junko Takeuchi",
      "character": "Naruto Uzumaki (voice)",
      "profilePath": "/assets/media/cast/junko-takeuchi-3848850f3770.png"
    },
    {
      "id": 95021,
      "name": "Kazuhiko Inoue",
      "character": "Kakashi Hatake (voice)",
      "profilePath": "/assets/media/cast/kazuhiko-inoue-fedc2c87d9b3.png"
    },
    {
      "id": 95300,
      "name": "Chie Nakamura",
      "character": "Sakura Haruno (voice)",
      "profilePath": "/assets/media/cast/chie-nakamura-d3160cb1e008.png"
    }
  ],
  "tv:114410": [
    {
      "id": 133625,
      "name": "Fairouz Ai",
      "character": "Power (voice)",
      "profilePath": "/assets/media/cast/fairouz-ai-416134d50257.jpg"
    },
    {
      "id": 284463,
      "name": "Kikunosuke Toya",
      "character": "Denji (voice)",
      "profilePath": "/assets/media/cast/kikunosuke-toya-e422c3cd4f4e.png"
    },
    {
      "id": 158510,
      "name": "Shougo Sakata",
      "character": "Aki Hayakawa (voice)",
      "profilePath": "/assets/media/cast/shougo-sakata-fbaa707ea783.jpg"
    },
    {
      "id": 124923,
      "name": "Tomori Kusunoki",
      "character": "Makima (voice)",
      "profilePath": "/assets/media/cast/tomori-kusunoki-b74d5cc80847.png"
    },
    {
      "id": 111453,
      "name": "Shiori Izawa",
      "character": "Pochita (voice)",
      "profilePath": "/assets/media/cast/shiori-izawa-556b5d2070b2.png"
    },
    {
      "id": 95655,
      "name": "Mariya Ise",
      "character": "Himeno (voice)",
      "profilePath": "/assets/media/cast/mariya-ise-152b01360746.png"
    },
    {
      "id": 109251,
      "name": "You Taichi",
      "character": "Akane Sawatari  (voice)",
      "profilePath": "/assets/media/cast/you-taichi-ba5d65b87717.png"
    },
    {
      "id": 96637,
      "name": "Yuuya Uchida",
      "character": "Bouryoku no Majin (voice)",
      "profilePath": "/assets/media/cast/yuuya-uchida-6ee44c0bea02.png"
    }
  ],
  "tv:30991": [
    {
      "id": 95011,
      "name": "Kouichi Yamadera",
      "character": "Spike Spiegel (voice)",
      "profilePath": "/assets/media/cast/kouichi-yamadera-3893b30a9890.png"
    },
    {
      "id": 95014,
      "name": "Megumi Hayashibara",
      "character": "Faye Valentine (voice)",
      "profilePath": "/assets/media/cast/megumi-hayashibara-ecc354214c15.png"
    },
    {
      "id": 95357,
      "name": "Unshou Ishizuka",
      "character": "Jet Black (voice)",
      "profilePath": "/assets/media/cast/unshou-ishizuka-9062067b8d08.png"
    },
    {
      "id": 95658,
      "name": "Aoi Tada",
      "character": "Edward Wong Hau Pepelu Tivrusky IV (voice)",
      "profilePath": "/assets/media/cast/aoi-tada-b455fb6dd2a0.png"
    },
    {
      "id": 95084,
      "name": "Norio Wakamoto",
      "character": "Vicious (voice)",
      "profilePath": "/assets/media/cast/norio-wakamoto-a2984c9c7ec8.png"
    },
    {
      "id": 95497,
      "name": "Gara Takashima",
      "character": "Julia (voice)",
      "profilePath": "/assets/media/cast/gara-takashima-6d5ee6600b83.png"
    },
    {
      "id": 95262,
      "name": "Kenyuu Horiuchi",
      "character": "Grencia Mars Elijah Guo Eckener (voice)",
      "profilePath": "/assets/media/cast/kenyuu-horiuchi-8126b66c8da3.jpg"
    }
  ],
  "tv:13916": [
    {
      "id": 95067,
      "name": "Kappei Yamaguchi",
      "character": "L Lawliet (voice)",
      "profilePath": "/assets/media/cast/kappei-yamaguchi-dc19b5c46320.png"
    },
    {
      "id": 95292,
      "name": "Shidou Nakamura",
      "character": "Ryuk (voice)",
      "profilePath": "/assets/media/cast/shidou-nakamura-598c099074ad.jpg"
    },
    {
      "id": 95065,
      "name": "Mamoru Miyano",
      "character": "Light Yagami (voice)",
      "profilePath": "/assets/media/cast/mamoru-miyano-ccfe17697b5c.png"
    },
    {
      "id": 95286,
      "name": "Nozomu Sasaki",
      "character": "Mihael Keehl (voice)",
      "profilePath": "/assets/media/cast/nozomu-sasaki-2966c226ef10.png"
    },
    {
      "id": 95181,
      "name": "Noriko Hidaka",
      "character": "Nate River (voice)",
      "profilePath": "/assets/media/cast/noriko-hidaka-c70798fe48f4.png"
    },
    {
      "id": 95004,
      "name": "Aya Hirano",
      "character": "Misa Amane (voice)",
      "profilePath": "/assets/media/cast/aya-hirano-f745f9473357.png"
    },
    {
      "id": 95293,
      "name": "Ryou Naitou",
      "character": "Touta Matsuda (voice)",
      "profilePath": "/assets/media/cast/ryou-naitou-e48151f46e5a.jpg"
    },
    {
      "id": 95338,
      "name": "Naoya Uchida",
      "character": "Souichirou Yagami (voice)",
      "profilePath": "/assets/media/cast/naoya-uchida-343e552737c2.png"
    }
  ],
  "tv:31911": [
    {
      "id": 95082,
      "name": "Romi Park",
      "character": "Edward Elric (voice)",
      "profilePath": "/assets/media/cast/romi-park-576ea48c5cbc.png"
    },
    {
      "id": 95008,
      "name": "Rie Kugimiya",
      "character": "Alphonse Elric (voice)",
      "profilePath": "/assets/media/cast/rie-kugimiya-e8c9e75bd7e7.png"
    },
    {
      "id": 95046,
      "name": "Megumi Takamoto",
      "character": "Winry Rockbell (voice)",
      "profilePath": "/assets/media/cast/megumi-takamoto-cef0dd605ece.jpg"
    },
    {
      "id": 96542,
      "name": "Miyoko Asou",
      "character": "Pinako Rockbell (voice)",
      "profilePath": "/assets/media/cast/miyoko-asou-ec9348e06719.jpg"
    },
    {
      "id": 95720,
      "name": "Kenta Miyake",
      "character": "Scar (voice)",
      "profilePath": "/assets/media/cast/kenta-miyake-d148d45a1039.jpg"
    },
    {
      "id": 96664,
      "name": "Shouko Tsuda",
      "character": "Izumi Curtis (voice)",
      "profilePath": "/assets/media/cast/shouko-tsuda-c0ff4eb04e9f.jpg"
    },
    {
      "id": 95022,
      "name": "Shinichirou Miki",
      "character": "Roy Mustang (voice)",
      "profilePath": "/assets/media/cast/shinichirou-miki-8ce1995a0a61.png"
    },
    {
      "id": 95063,
      "name": "Keiji Fujiwara",
      "character": "Maes Hughes (voice)",
      "profilePath": "/assets/media/cast/keiji-fujiwara-f47bc10e541f.jpg"
    }
  ],
  "tv:60863": [
    {
      "id": 110919,
      "name": "Ayumu Murase",
      "character": "Shouyou Hinata (voice)",
      "profilePath": "/assets/media/cast/ayumu-murase-bd1d576a9712.png"
    },
    {
      "id": 115156,
      "name": "Kaito Ishikawa",
      "character": "Tobio Kageyama (voice)",
      "profilePath": "/assets/media/cast/kaito-ishikawa-23e97e90e46c.png"
    },
    {
      "id": 95270,
      "name": "Nobuhiko Okamoto",
      "character": "Yuu Nishinoya (voice)",
      "profilePath": "/assets/media/cast/nobuhiko-okamoto-73dc8e05c790.png"
    },
    {
      "id": 95078,
      "name": "Kaori Nazuka",
      "character": "Kiyoko Shimizu (voice)",
      "profilePath": "/assets/media/cast/kaori-nazuka-cc6a18012e68.jpg"
    },
    {
      "id": 95088,
      "name": "Miyu Irino",
      "character": "Koushi Sugawara (voice)",
      "profilePath": "/assets/media/cast/miyu-irino-1e4b4ea38070.png"
    },
    {
      "id": 95245,
      "name": "Satoshi Hino",
      "character": "Daichi Sawamura (voice)",
      "profilePath": "/assets/media/cast/satoshi-hino-74fa9451d75b.jpg"
    },
    {
      "id": 116157,
      "name": "Yuu Hayashi",
      "character": "Ryuunosuke Tanaka (voice)",
      "profilePath": "/assets/media/cast/yuu-hayashi-d733dcbbb7fb.png"
    },
    {
      "id": 96764,
      "name": "Kouki Uchiyama",
      "character": "Kei Tsukishima (voice)",
      "profilePath": "/assets/media/cast/kouki-uchiyama-5f709f71b004.png"
    }
  ],
  "tv:67075": [
    {
      "id": 119798,
      "name": "Setsuo Itou",
      "character": "Shigeo Kageyama (voice)",
      "profilePath": "/assets/media/cast/setsuo-itou-dc54fa2601d5.jpg"
    },
    {
      "id": 95079,
      "name": "Takahiro Sakurai",
      "character": "Arataka Reigen (voice)",
      "profilePath": "/assets/media/cast/takahiro-sakurai-614304c3aec9.jpg"
    },
    {
      "id": 95146,
      "name": "Akio Ootsuka",
      "character": "Ekubo (voice)",
      "profilePath": "/assets/media/cast/akio-ootsuka-595234935417.jpg"
    },
    {
      "id": 95088,
      "name": "Miyu Irino",
      "character": "Ritsu Kageyama (voice)",
      "profilePath": "/assets/media/cast/miyu-irino-1e4b4ea38070.png"
    },
    {
      "id": 106817,
      "name": "Yoshitsugu Matsuoka",
      "character": "Teruki Hanazawa (voice)",
      "profilePath": "/assets/media/cast/yoshitsugu-matsuoka-f27ff89d5acf.png"
    },
    {
      "id": 100626,
      "name": "Yoshimasa Hosoya",
      "character": "Tenga Onigawara (voice)",
      "profilePath": "/assets/media/cast/yoshimasa-hosoya-f10ed38ab8ad.jpg"
    },
    {
      "id": 112215,
      "name": "Atsumi Tanezaki",
      "character": "Tome Kurata (voice)",
      "profilePath": "/assets/media/cast/atsumi-tanezaki-b4b744323d0e.jpg"
    }
  ],
  "tv:65930": [
    {
      "id": 95270,
      "name": "Nobuhiko Okamoto",
      "character": "Katsuki Bakugou (voice)",
      "profilePath": "/assets/media/cast/nobuhiko-okamoto-73dc8e05c790.png"
    },
    {
      "id": 106622,
      "name": "Ayane Sakura",
      "character": "Ochako Uraraka (voice)",
      "profilePath": "/assets/media/cast/ayane-sakura-45303d3262a6.png"
    },
    {
      "id": 95720,
      "name": "Kenta Miyake",
      "character": "Toshinori Yagi (voice)",
      "profilePath": "/assets/media/cast/kenta-miyake-d148d45a1039.jpg"
    },
    {
      "id": 116971,
      "name": "Daiki Yamashita",
      "character": "Izuku Midoriya (voice)",
      "profilePath": "/assets/media/cast/daiki-yamashita-f9ba47f85cb9.png"
    },
    {
      "id": 95672,
      "name": "Yuuki Kaji",
      "character": "Shouto Todoroki (voice)",
      "profilePath": "/assets/media/cast/yuuki-kaji-4cfc92809ecd.png"
    },
    {
      "id": 115156,
      "name": "Kaito Ishikawa",
      "character": "Tenya Iida (voice)",
      "profilePath": "/assets/media/cast/kaito-ishikawa-23e97e90e46c.png"
    },
    {
      "id": 101686,
      "name": "Aoi Yuuki",
      "character": "Tsuyu Asui (voice)",
      "profilePath": "/assets/media/cast/aoi-yuuki-473617ff3588.png"
    },
    {
      "id": 95095,
      "name": "Junichi Suwabe",
      "character": "Shouta Aizawa (voice)",
      "profilePath": "/assets/media/cast/junichi-suwabe-dc2bd1b0f46c.png"
    }
  ],
  "tv:890": [
    {
      "id": 95287,
      "name": "Megumi Ogata",
      "character": "Shinji Ikari (voice)",
      "profilePath": "/assets/media/cast/megumi-ogata-ca0e9f13a149.png"
    },
    {
      "id": 95009,
      "name": "Kotono Mitsuishi",
      "character": "Misato Katsuragi (voice)",
      "profilePath": "/assets/media/cast/kotono-mitsuishi-833897c72073.png"
    },
    {
      "id": 95014,
      "name": "Megumi Hayashibara",
      "character": "Rei Ayanami (voice)",
      "profilePath": "/assets/media/cast/megumi-hayashibara-ecc354214c15.png"
    },
    {
      "id": 95458,
      "name": "Yuuko Miyamura",
      "character": "Asuka Langley Souryuu (voice)",
      "profilePath": "/assets/media/cast/yuuko-miyamura-3e86692953d2.png"
    },
    {
      "id": 95694,
      "name": "Tetsuya Iwanaga",
      "character": "Kensuke Aida (voice)",
      "profilePath": "/assets/media/cast/tetsuya-iwanaga-62534b92c4e0.jpg"
    },
    {
      "id": 95130,
      "name": "Yuriko Yamaguchi",
      "character": "Ritsuko Akagi (voice)",
      "profilePath": "/assets/media/cast/yuriko-yamaguchi-c906dfdf288a.png"
    },
    {
      "id": 95160,
      "name": "Takehito Koyasu",
      "character": "Shigeru Aoba (voice)",
      "profilePath": "/assets/media/cast/takehito-koyasu-a6b4a9cbc8d9.jpg"
    },
    {
      "id": 95333,
      "name": "Motomu Kiyokawa",
      "character": "Kohzou Fuyutsuki (voice)",
      "profilePath": "/assets/media/cast/motomu-kiyokawa-5bc5cad17c67.png"
    }
  ],
  "tv:63926": [
    {
      "id": 112635,
      "name": "Makoto Furukawa",
      "character": "Saitama (voice)",
      "profilePath": "/assets/media/cast/makoto-furukawa-f9354a2dd51c.png"
    },
    {
      "id": 115156,
      "name": "Kaito Ishikawa",
      "character": "Genos (voice)",
      "profilePath": "/assets/media/cast/kaito-ishikawa-23e97e90e46c.png"
    },
    {
      "id": 95672,
      "name": "Yuuki Kaji",
      "character": "Onsoku no Sonic (voice)",
      "profilePath": "/assets/media/cast/yuuki-kaji-4cfc92809ecd.png"
    },
    {
      "id": 95022,
      "name": "Shinichirou Miki",
      "character": "Sneck (voice)",
      "profilePath": "/assets/media/cast/shinichirou-miki-8ce1995a0a61.png"
    },
    {
      "id": 95087,
      "name": "Daisuke Namikawa",
      "character": "Genus Hakase (voice)",
      "profilePath": "/assets/media/cast/daisuke-namikawa-0769d9a8cf7c.png"
    },
    {
      "id": 102914,
      "name": "Jirou Saitou",
      "character": "Juu Ou (voice)",
      "profilePath": "/assets/media/cast/jirou-saitou-a41437f35dfc.jpg"
    },
    {
      "id": 106158,
      "name": "Hiroki Gotou",
      "character": "Zeniru (voice)",
      "profilePath": "/assets/media/cast/hiroki-gotou-fc05c25f7094.jpg"
    }
  ],
  "tv:203737": [
    {
      "id": 107961,
      "name": "Megumi Han",
      "character": "Kana Arima (voice)",
      "profilePath": "/assets/media/cast/megumi-han-a4ba171a725a.jpg"
    },
    {
      "id": 293910,
      "name": "Yurie Igoma",
      "character": "Ruby Hoshino (voice)",
      "profilePath": "/assets/media/cast/yurie-igoma-0d5435d4d94b.png"
    },
    {
      "id": 128426,
      "name": "Takeo Ootsuka",
      "character": "Aquamarine Hoshino (voice)",
      "profilePath": "/assets/media/cast/takeo-ootsuka-b7c9ddea3eef.png"
    },
    {
      "id": 119331,
      "name": "Rie Takahashi",
      "character": "Ai Hoshino (voice)",
      "profilePath": "/assets/media/cast/rie-takahashi-954fcc2b4db4.jpg"
    },
    {
      "id": 107041,
      "name": "Rumi Ookubo",
      "character": "MEM-cho (voice)",
      "profilePath": "/assets/media/cast/rumi-ookubo-46012cdf6302.jpg"
    },
    {
      "id": 118806,
      "name": "Lynn",
      "character": "Miyako Saitou (voice)",
      "profilePath": "/assets/media/cast/lynn-9f1dd01933fb.jpg"
    },
    {
      "id": 95801,
      "name": "Yasuyuki Kase",
      "character": "Taishi Gotanda (voice)",
      "profilePath": "/assets/media/cast/yasuyuki-kase-8863d000c2e8.png"
    },
    {
      "id": 106787,
      "name": "Asami Seto",
      "character": "Frill Shiranui (voice)",
      "profilePath": "/assets/media/cast/asami-seto-01135d14da55.jpg"
    }
  ],
  "tv:127532": [
    {
      "id": 151336,
      "name": "Taito Ban",
      "character": "Jin-U Seong (voice)",
      "profilePath": "/assets/media/cast/taito-ban-9989cd86d02d.png"
    },
    {
      "id": 125577,
      "name": "Rina Honizumi",
      "character": "Ju-Hui Lee (voice)",
      "profilePath": "/assets/media/cast/rina-honizumi-f4b30769899b.jpg"
    },
    {
      "id": 118602,
      "name": "Reina Ueda",
      "character": "Hae-In Cha (voice)",
      "profilePath": "/assets/media/cast/reina-ueda-614d74a58a3c.jpg"
    },
    {
      "id": 95236,
      "name": "Hiroki Touchi",
      "character": "Yun-Ho Baek (voice)",
      "profilePath": "/assets/media/cast/hiroki-touchi-5032e765e372.png"
    },
    {
      "id": 112635,
      "name": "Makoto Furukawa",
      "character": "Jin-Cheol U (voice)",
      "profilePath": "/assets/media/cast/makoto-furukawa-f9354a2dd51c.png"
    },
    {
      "id": 95183,
      "name": "Daisuke Hirakawa",
      "character": "Jong-In Choi (voice)",
      "profilePath": "/assets/media/cast/daisuke-hirakawa-e3c1c9202e54.png"
    },
    {
      "id": 95804,
      "name": "Eiji Hanawa",
      "character": "Chi-Yul Song (voice)",
      "profilePath": "/assets/media/cast/eiji-hanawa-77c00f3a9a15.png"
    },
    {
      "id": 95330,
      "name": "Banjou Ginga",
      "character": "Geon-Hui Go (voice)",
      "profilePath": "/assets/media/cast/banjou-ginga-06080e2ab34d.png"
    }
  ],
  "tv:120089": [
    {
      "id": 95869,
      "name": "Saori Hayami",
      "character": "Yor Forger (voice)",
      "profilePath": "/assets/media/cast/saori-hayami-e28c1f084d03.png"
    },
    {
      "id": 112215,
      "name": "Atsumi Tanezaki",
      "character": "Anya Forger (voice)",
      "profilePath": "/assets/media/cast/atsumi-tanezaki-b4b744323d0e.jpg"
    },
    {
      "id": 102695,
      "name": "Takuya Eguchi",
      "character": "Loid Forger (voice)",
      "profilePath": "/assets/media/cast/takuya-eguchi-ce7dbfcf0bc5.jpg"
    },
    {
      "id": 105273,
      "name": "Kenichirou Matsuda",
      "character": "Narrator (voice)",
      "profilePath": "/assets/media/cast/kenichirou-matsuda-91746129175e.png"
    },
    {
      "id": 95052,
      "name": "Emiri Katou",
      "character": "Becky Blackbell (voice)",
      "profilePath": "/assets/media/cast/emiri-katou-2ae1c7cb4070.jpg"
    },
    {
      "id": 119740,
      "name": "Natsumi Fujiwara",
      "character": "Damian Desmond (voice)",
      "profilePath": "/assets/media/cast/natsumi-fujiwara-34432c574db6.png"
    },
    {
      "id": 227375,
      "name": "Mirei Kumagai",
      "character": "Yuuri Briar (voice)",
      "profilePath": "/assets/media/cast/mirei-kumagai-f2bcf5ccc93e.png"
    },
    {
      "id": 95428,
      "name": "Yuuko Kaida",
      "character": "Sylvia Sherwood (voice)",
      "profilePath": "/assets/media/cast/yuuko-kaida-3276c85bc61d.png"
    }
  ],
  "tv:42509": [
    {
      "id": 95065,
      "name": "Mamoru Miyano",
      "character": "Rintarou Okabe (voice)",
      "profilePath": "/assets/media/cast/mamoru-miyano-ccfe17697b5c.png"
    },
    {
      "id": 103662,
      "name": "Asami Imai",
      "character": "Kurisu Makise (voice)",
      "profilePath": "/assets/media/cast/asami-imai-8a71f955104d.png"
    },
    {
      "id": 95185,
      "name": "Kana Hanazawa",
      "character": "Mayuri Shiina (voice)",
      "profilePath": "/assets/media/cast/kana-hanazawa-73ac3dc3bc1d.png"
    },
    {
      "id": 95001,
      "name": "Tomokazu Seki",
      "character": "Itaru Hashida (voice)",
      "profilePath": "/assets/media/cast/tomokazu-seki-8239cf2e798c.png"
    },
    {
      "id": 95027,
      "name": "Yukari Tamura",
      "character": "Suzuha Amane (voice)",
      "profilePath": "/assets/media/cast/yukari-tamura-e1dfc65234a9.jpg"
    },
    {
      "id": 95034,
      "name": "Yuu Kobayashi",
      "character": "Luka Urushibara (voice)",
      "profilePath": "/assets/media/cast/yuu-kobayashi-7f1642db204a.png"
    },
    {
      "id": 95258,
      "name": "Haruko Momoi",
      "character": "Rumiho Akiha (voice)",
      "profilePath": "/assets/media/cast/haruko-momoi-31b726ccfa54.jpg"
    },
    {
      "id": 95211,
      "name": "Saori Gotou",
      "character": "Moeka Kiryuu (voice)",
      "profilePath": "/assets/media/cast/saori-gotou-171cceb8f5ae.png"
    }
  ],
  "tv:45782": [
    {
      "id": 106817,
      "name": "Yoshitsugu Matsuoka",
      "character": "Kazuto Kirigaya (voice)",
      "profilePath": "/assets/media/cast/yoshitsugu-matsuoka-f27ff89d5acf.png"
    },
    {
      "id": 95890,
      "name": "Haruka Tomatsu",
      "character": "Asuna Yuuki (voice)",
      "profilePath": "/assets/media/cast/haruka-tomatsu-8c8e99ad8cd8.png"
    },
    {
      "id": 101996,
      "name": "Ayana Taketatsu",
      "character": "Suguha Kirigaya (voice)",
      "profilePath": "/assets/media/cast/ayana-taketatsu-d76d7c671c94.jpg"
    },
    {
      "id": 95011,
      "name": "Kouichi Yamadera",
      "character": "Akihiko Kayaba (voice)",
      "profilePath": "/assets/media/cast/kouichi-yamadera-3893b30a9890.png"
    },
    {
      "id": 95125,
      "name": "Hiroaki Hirata",
      "character": "Ryoutarou Tsuboi (voice)",
      "profilePath": "/assets/media/cast/hiroaki-hirata-d61dc4be7a7d.png"
    },
    {
      "id": 101755,
      "name": "Kazuhiro Yamaji",
      "character": "Shouzou Yuuki (voice)",
      "profilePath": "/assets/media/cast/kazuhiro-yamaji-a8952b4ce4cd.png"
    },
    {
      "id": 95054,
      "name": "Aya Endou",
      "character": "Midori Kirigaya (voice)",
      "profilePath": "/assets/media/cast/aya-endou-b775faccd455.jpg"
    },
    {
      "id": 100250,
      "name": "Rina Hidaka",
      "character": "Keiko Ayano (voice)",
      "profilePath": "/assets/media/cast/rina-hidaka-feb46e9c3d58.jpg"
    }
  ],
  "tv:105009": [
    {
      "id": 95735,
      "name": "Tatsuhisa Suzuki",
      "character": "Ken Ryuuguji (voice)",
      "profilePath": "/assets/media/cast/tatsuhisa-suzuki-d97dcd6d1442.jpg"
    },
    {
      "id": 119517,
      "name": "Azumi Waki",
      "character": "Hinata Tachibana (voice)",
      "profilePath": "/assets/media/cast/azumi-waki-a4c92475b78e.jpg"
    },
    {
      "id": 116157,
      "name": "Yuu Hayashi",
      "character": "Manjirou Sano (voice)",
      "profilePath": "/assets/media/cast/yuu-hayashi-d733dcbbb7fb.png"
    },
    {
      "id": 153049,
      "name": "Yuuki Shin",
      "character": "Takemichi Hanagaki (voice)",
      "profilePath": "/assets/media/cast/yuuki-shin-67f6700a8a8e.png"
    },
    {
      "id": 110743,
      "name": "Ryouta Oosaka",
      "character": "Naoto Tachibana (voice)",
      "profilePath": "/assets/media/cast/ryouta-oosaka-23e678d2d2bf.png"
    },
    {
      "id": 95178,
      "name": "Shoutarou Morikubo",
      "character": "Tetta Kisaki (voice)",
      "profilePath": "/assets/media/cast/shoutarou-morikubo-60e387e7b2e4.png"
    },
    {
      "id": 95494,
      "name": "Takuma Terashima",
      "character": "Atsushi Sendou (voice)",
      "profilePath": "/assets/media/cast/takuma-terashima-448b2b7afdd1.png"
    },
    {
      "id": 95245,
      "name": "Satoshi Hino",
      "character": "Masataka Kiyomizu (voice)",
      "profilePath": "/assets/media/cast/satoshi-hino-74fa9451d75b.jpg"
    }
  ],
  "tv:88803": [
    {
      "id": 118738,
      "name": "Shizuka Ishigami",
      "character": "Thorfinn Karlsefni (voice)",
      "profilePath": "/assets/media/cast/shizuka-ishigami-f9045f5ef693.png"
    },
    {
      "id": 127542,
      "name": "Maki Kawase",
      "character": "Askeladd (voice)",
      "profilePath": "/assets/media/cast/maki-kawase-fedfe5bc48fc.png"
    },
    {
      "id": 95819,
      "name": "Kenshou Ono",
      "character": "Canute Svenson (voice)",
      "profilePath": "/assets/media/cast/kenshou-ono-d1ba535d1ba3.jpg"
    },
    {
      "id": 105273,
      "name": "Kenichirou Matsuda",
      "character": "Thors Snorresson (voice)",
      "profilePath": "/assets/media/cast/kenichirou-matsuda-91746129175e.png"
    },
    {
      "id": 95146,
      "name": "Akio Ootsuka",
      "character": "Thorkell (voice)",
      "profilePath": "/assets/media/cast/akio-ootsuka-595234935417.jpg"
    },
    {
      "id": 95025,
      "name": "Hiroki Yasumoto",
      "character": "Bjorn (voice)",
      "profilePath": "/assets/media/cast/hiroki-yasumoto-748491cc9f93.jpg"
    },
    {
      "id": 95926,
      "name": "Youji Ueda",
      "character": "Leif Erikson (voice)",
      "profilePath": "/assets/media/cast/youji-ueda-04bfe0291ffc.png"
    },
    {
      "id": 95245,
      "name": "Satoshi Hino",
      "character": "Willibald (voice)",
      "profilePath": "/assets/media/cast/satoshi-hino-74fa9451d75b.jpg"
    }
  ]
};

export const RECOMMENDATIONS_BY_TITLE_KEY: Record<string, Array<{ type: 'movie' | 'tv'; id: number }>> = {
  "movie:1003596": [
    {
      "type": "movie",
      "id": 271110
    },
    {
      "type": "movie",
      "id": 299536
    },
    {
      "type": "movie",
      "id": 447365
    },
    {
      "type": "movie",
      "id": 320288
    },
    {
      "type": "movie",
      "id": 283995
    },
    {
      "type": "movie",
      "id": 10138
    },
    {
      "type": "movie",
      "id": 299534
    },
    {
      "type": "movie",
      "id": 1452
    },
    {
      "type": "movie",
      "id": 640146
    },
    {
      "type": "movie",
      "id": 1155089
    },
    {
      "type": "movie",
      "id": 634649
    },
    {
      "type": "movie",
      "id": 24428
    }
  ],
  "tv:2734": [
    {
      "type": "tv",
      "id": 91275
    },
    {
      "type": "tv",
      "id": 61555
    },
    {
      "type": "tv",
      "id": 1486
    },
    {
      "type": "tv",
      "id": 4040
    },
    {
      "type": "tv",
      "id": 204490
    },
    {
      "type": "tv",
      "id": 64513
    },
    {
      "type": "tv",
      "id": 29574
    },
    {
      "type": "tv",
      "id": 96450
    },
    {
      "type": "tv",
      "id": 4920
    },
    {
      "type": "tv",
      "id": 92926
    },
    {
      "type": "tv",
      "id": 81922
    }
  ]
};

export const DIRECTORS_BY_TITLE_KEY: Record<string, string[]> = {
  "movie:27205": [
    "Christopher Nolan"
  ],
  "movie:155": [
    "Christopher Nolan"
  ],
  "movie:157336": [
    "Christopher Nolan"
  ],
  "movie:1124": [
    "Christopher Nolan"
  ],
  "movie:77": [
    "Christopher Nolan"
  ],
  "movie:496243": [
    "Bong Joon-ho"
  ],
  "movie:129": [
    "Hayao Miyazaki"
  ],
  "movie:372058": [
    "Makoto Shinkai"
  ],
  "movie:508883": [
    "Hayao Miyazaki"
  ],
  "movie:120": [
    "Peter Jackson"
  ],
  "movie:121": [
    "Peter Jackson"
  ],
  "movie:122": [
    "Peter Jackson"
  ],
  "movie:98": [
    "Ridley Scott"
  ],
  "movie:857": [
    "Steven Spielberg"
  ],
  "movie:424": [
    "Steven Spielberg"
  ],
  "movie:497": [
    "Frank Darabont"
  ],
  "movie:807": [
    "David Fincher"
  ],
  "movie:274": [
    "Jonathan Demme"
  ],
  "movie:769": [
    "Martin Scorsese"
  ],
  "movie:1422": [
    "Martin Scorsese"
  ],
  "movie:68718": [
    "Quentin Tarantino"
  ],
  "movie:16869": [
    "Quentin Tarantino"
  ],
  "movie:244786": [
    "Damien Chazelle"
  ],
  "movie:313369": [
    "Damien Chazelle"
  ],
  "movie:76341": [
    "George Miller"
  ],
  "movie:335984": [
    "Denis Villeneuve"
  ],
  "movie:329865": [
    "Denis Villeneuve"
  ],
  "movie:37799": [
    "David Fincher"
  ],
  "movie:6977": [
    "Joel Coen",
    "Ethan Coen"
  ],
  "movie:7345": [
    "Paul Thomas Anderson"
  ],
  "movie:106646": [
    "Martin Scorsese"
  ],
  "movie:11324": [
    "Martin Scorsese"
  ],
  "movie:640": [
    "Steven Spielberg"
  ],
  "movie:37165": [
    "Peter Weir"
  ],
  "movie:38": [
    "Michel Gondry"
  ],
  "movie:115": [
    "Joel Coen",
    "Ethan Coen"
  ],
  "movie:694": [
    "Stanley Kubrick"
  ],
  "movie:62": [
    "Stanley Kubrick"
  ],
  "movie:348": [
    "Ridley Scott"
  ],
  "movie:280": [
    "James Cameron"
  ],
  "movie:329": [
    "Steven Spielberg"
  ],
  "movie:105": [
    "Robert Zemeckis"
  ],
  "movie:8587": [
    "Roger Allers",
    "Rob Minkoff"
  ],
  "movie:862": [
    "John Lasseter"
  ],
  "movie:12": [
    "Andrew Stanton"
  ],
  "movie:10681": [
    "Andrew Stanton"
  ],
  "movie:14160": [
    "Pete Docter"
  ],
  "movie:354912": [
    "Lee Unkrich"
  ],
  "movie:150540": [
    "Pete Docter"
  ],
  "movie:19": [
    "Fritz Lang"
  ],
  "movie:402431": [
    "Jon M. Chu"
  ],
  "movie:20453": [
    "Rajkumar Hirani"
  ]
};

export const CREATORS_BY_TITLE_KEY: Record<string, string[]> = {
  "tv:1396": [
    "Vince Gilligan"
  ],
  "tv:70523": [
    "Baran bo Odar",
    "Jantje Friese"
  ],
  "tv:47": [
    "Roberto Gómez Bolaños"
  ],
  "tv:101352": [
    "Deepak Kumar Mishra"
  ],
  "tv:79352": [
    "Vikramaditya Motwane"
  ],
  "tv:4057": [
    "Jeff Davis"
  ],
  "tv:1429": [
    "Hajime Isayama"
  ]
};

export const COLLECTION_BY_TITLE_KEY: Record<
  string,
  { id: number; name: string; items: Array<{ type: 'movie' | 'tv'; id: number }> }
> = {
  "movie:256040": {
    "id": 87096,
    "name": "Baahubali Collection",
    "items": [
      {
        "type": "movie",
        "id": 256040
      },
      {
        "type": "movie",
        "id": 350312
      }
    ]
  },
  "movie:350312": {
    "id": 87096,
    "name": "Baahubali Collection",
    "items": [
      {
        "type": "movie",
        "id": 256040
      },
      {
        "type": "movie",
        "id": 350312
      }
    ]
  },
  "movie:564147": {
    "id": 1000001,
    "name": "K.G.F Collection",
    "items": [
      {
        "type": "movie",
        "id": 564147
      },
      {
        "type": "movie",
        "id": 587412
      }
    ]
  },
  "movie:587412": {
    "id": 1000001,
    "name": "K.G.F Collection",
    "items": [
      {
        "type": "movie",
        "id": 564147
      },
      {
        "type": "movie",
        "id": 587412
      }
    ]
  }
};
