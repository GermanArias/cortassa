export const schema = `
CREATE TABLE Users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  passwordHash TEXT NOT NULL,
  isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0,1)),
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  deletedAt TEXT
) STRICT;

CREATE TABLE TaskStatuses (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL UNIQUE,
  displayOrder INTEGER NOT NULL UNIQUE, isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0,1))
) STRICT;
CREATE TABLE TaskPriorities (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL UNIQUE,
  displayOrder INTEGER NOT NULL UNIQUE, isActive INTEGER NOT NULL DEFAULT 1 CHECK(isActive IN (0,1))
) STRICT;
CREATE TABLE TaskStatusTransitions (
  fromStatusId INTEGER NOT NULL REFERENCES TaskStatuses(id),
  toStatusId INTEGER NOT NULL REFERENCES TaskStatuses(id),
  PRIMARY KEY(fromStatusId,toStatusId), CHECK(fromStatusId<>toStatusId)
) STRICT;

CREATE TABLE Tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId INTEGER NOT NULL REFERENCES Users(id),
  statusId INTEGER NOT NULL DEFAULT 1 REFERENCES TaskStatuses(id),
  priorityId INTEGER NOT NULL DEFAULT 2 REFERENCES TaskPriorities(id),
  title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 5 AND 100),
  normalizedTitle TEXT NOT NULL,
  comment TEXT CHECK(length(comment) BETWEEN 1 AND 100),
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  completedAt TEXT,
  deletedAt TEXT,
  CHECK(comment IS NULL OR completedAt IS NOT NULL)
) STRICT;
CREATE INDEX tasksByDate ON Tasks(userId,createdAt,id) WHERE deletedAt IS NULL;
CREATE INDEX tasksByStatus ON Tasks(userId,statusId,createdAt,id) WHERE deletedAt IS NULL;
CREATE INDEX tasksByPriority ON Tasks(userId,priorityId,createdAt,id) WHERE deletedAt IS NULL;

CREATE TABLE UserSettings (
  userId INTEGER PRIMARY KEY REFERENCES Users(id),
  theme TEXT NOT NULL DEFAULT 'light' CHECK(theme IN ('light','dark')),
  defaultView TEXT NOT NULL DEFAULT 'list' CHECK(defaultView IN ('list','board')),
  pageSize INTEGER NOT NULL DEFAULT 10 CHECK(pageSize IN (5,10,20)),
  sortBy TEXT NOT NULL DEFAULT 'createdAt' CHECK(sortBy IN ('createdAt','priority')),
  sortOrder TEXT NOT NULL DEFAULT 'desc' CHECK(sortOrder IN ('asc','desc')),
  updatedAt TEXT NOT NULL
) STRICT;
CREATE TABLE UserColumnSettings (
  userId INTEGER NOT NULL REFERENCES Users(id),
  statusId INTEGER NOT NULL REFERENCES TaskStatuses(id),
  pageSize INTEGER NOT NULL DEFAULT 10 CHECK(pageSize IN (5,10,20)),
  updatedAt TEXT NOT NULL,
  PRIMARY KEY(userId,statusId)
) STRICT;
CREATE TABLE UserStatusFilters (
  userId INTEGER NOT NULL REFERENCES Users(id),
  statusId INTEGER NOT NULL REFERENCES TaskStatuses(id),
  PRIMARY KEY(userId,statusId)
) STRICT;
CREATE TABLE UserPriorityFilters (
  userId INTEGER NOT NULL REFERENCES Users(id),
  priorityId INTEGER NOT NULL REFERENCES TaskPriorities(id),
  PRIMARY KEY(userId,priorityId)
) STRICT;

INSERT INTO TaskStatuses(id,code,name,displayOrder) VALUES
 (1,'PENDING','Pendiente',1),(2,'IN_PROGRESS','En proceso',2),(3,'COMPLETED','Completada',3);
INSERT INTO TaskPriorities(id,code,name,displayOrder) VALUES
 (1,'LOW','Baja',1),(2,'MEDIUM','Media',2),(3,'HIGH','Alta',3);
INSERT INTO TaskStatusTransitions VALUES (1,2),(2,3);
`;
