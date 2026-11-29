# The synonym list

`wordset-synonyms.json`: 71,056 words, 120,945 same-meaning links, from the Wordset Dictionary by Wordset, Inc.
(https://github.com/wordset/wordset-dictionary, commit 4503bfafbe4556361a296b9d368c18168dfb56c3). Only the synonyms were kept;
duplicates, self-links and empty values were removed; nothing was generated or guessed. `metadata.json` has the checksums.

Licence: Creative Commons Attribution-ShareAlike 4.0 (this data file and any changed copy of it), with the Princeton WordNet 3.0
notice. Both are in `LICENSE-WORDSET.txt`; keep it with every copy. The rest of Studio 56 is MIT; the synonym list keeps its own licence.

Studio 56 reads it through `bin/find.mjs`: every word is looked up here, so a search reaches same-meaning words.
A word with several meanings brings all of them: check the meaning that fits.
