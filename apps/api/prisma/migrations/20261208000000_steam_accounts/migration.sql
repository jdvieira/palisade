-- CreateTable
CREATE TABLE "SteamAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "usernameEnc" TEXT NOT NULL,
    "sessionEnc" TEXT NOT NULL,
    "needsLogin" BOOLEAN NOT NULL DEFAULT false,
    "sharedWithAll" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SteamAccount_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SteamAccountShare" (
    "accountId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    PRIMARY KEY ("accountId", "userId"),
    CONSTRAINT "SteamAccountShare_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "SteamAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SteamAccountShare_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "SteamAccount_ownerId_idx" ON "SteamAccount"("ownerId");

-- CreateIndex
CREATE INDEX "SteamAccountShare_userId_idx" ON "SteamAccountShare"("userId");
