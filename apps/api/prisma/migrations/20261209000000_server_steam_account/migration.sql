-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Server" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "map" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'Stopped',
    "maxPlayers" INTEGER NOT NULL DEFAULT 70,
    "clusterId" TEXT,
    "steamAccountId" TEXT,
    "gamePort" INTEGER NOT NULL,
    "rawSocketPort" INTEGER NOT NULL,
    "queryPort" INTEGER NOT NULL,
    "rconPort" INTEGER NOT NULL,
    "adminPasswordEnc" TEXT,
    "serverPasswordEnc" TEXT,
    "spectatorPasswordEnc" TEXT,
    "launchAdminPasswordEnc" TEXT,
    "configJson" TEXT NOT NULL DEFAULT '{}',
    "modIds" TEXT NOT NULL DEFAULT '[]',
    "artworkJson" TEXT,
    "containerId" TEXT,
    "installedBuildId" TEXT,
    "runningSince" DATETIME,
    "imageTag" TEXT,
    "crashReason" TEXT,
    "updateRequested" BOOLEAN NOT NULL DEFAULT false,
    "updateAvailable" BOOLEAN NOT NULL DEFAULT false,
    "modUpdateAvailable" BOOLEAN NOT NULL DEFAULT false,
    "configDirty" BOOLEAN NOT NULL DEFAULT false,
    "ramLimitMb" INTEGER,
    "cpuLimit" REAL,
    "backupKeep" INTEGER,
    "hostNetwork" BOOLEAN,
    "extraEnvEnc" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Server_clusterId_fkey" FOREIGN KEY ("clusterId") REFERENCES "Cluster" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Server_steamAccountId_fkey" FOREIGN KEY ("steamAccountId") REFERENCES "SteamAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Server" ("adminPasswordEnc", "artworkJson", "backupKeep", "clusterId", "configDirty", "configJson", "containerId", "cpuLimit", "crashReason", "createdAt", "extraEnvEnc", "game", "gamePort", "hostNetwork", "id", "imageTag", "installedBuildId", "launchAdminPasswordEnc", "map", "maxPlayers", "modIds", "modUpdateAvailable", "name", "queryPort", "ramLimitMb", "rawSocketPort", "rconPort", "runningSince", "serverPasswordEnc", "spectatorPasswordEnc", "state", "updateAvailable", "updateRequested", "updatedAt") SELECT "adminPasswordEnc", "artworkJson", "backupKeep", "clusterId", "configDirty", "configJson", "containerId", "cpuLimit", "crashReason", "createdAt", "extraEnvEnc", "game", "gamePort", "hostNetwork", "id", "imageTag", "installedBuildId", "launchAdminPasswordEnc", "map", "maxPlayers", "modIds", "modUpdateAvailable", "name", "queryPort", "ramLimitMb", "rawSocketPort", "rconPort", "runningSince", "serverPasswordEnc", "spectatorPasswordEnc", "state", "updateAvailable", "updateRequested", "updatedAt" FROM "Server";
DROP TABLE "Server";
ALTER TABLE "new_Server" RENAME TO "Server";
CREATE INDEX "Server_clusterId_idx" ON "Server"("clusterId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

