-- Running totals only: one row per day, garden and thing that happened. Nothing about who did it.
CREATE TABLE counts (site TEXT NOT NULL, day TEXT NOT NULL, garden INTEGER NOT NULL, event TEXT NOT NULL, total INTEGER NOT NULL, PRIMARY KEY (site, day, garden, event)) WITHOUT ROWID;
