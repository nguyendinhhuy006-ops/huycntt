IF OBJECT_ID(N'[app].workspace_meta',N'U') IS NULL
CREATE TABLE [app].workspace_meta(resource varchar(30) NOT NULL,code varchar(40) NOT NULL,data nvarchar(max) NOT NULL CHECK(ISJSON(data)=1),PRIMARY KEY(resource,code));
IF OBJECT_ID(N'[app].workspace_sessions',N'U') IS NULL
CREATE TABLE [app].workspace_sessions(id uniqueidentifier NOT NULL PRIMARY KEY,account_code varchar(20) NOT NULL,token_hash varchar(64) NOT NULL UNIQUE,csrf varchar(64) NOT NULL,expires_at datetimeoffset(3) NOT NULL,revoked_at datetimeoffset(3));
IF OBJECT_ID(N'[app].workspace_reads',N'U') IS NULL
CREATE TABLE [app].workspace_reads(notification_code varchar(20) NOT NULL,person_code varchar(20) NOT NULL,read_at datetimeoffset(3) NOT NULL DEFAULT SYSUTCDATETIME(),PRIMARY KEY(notification_code,person_code));
IF OBJECT_ID(N'[app].workspace_audit',N'U') IS NULL
CREATE TABLE [app].workspace_audit(id uniqueidentifier NOT NULL PRIMARY KEY,at datetimeoffset(3) NOT NULL,message nvarchar(2000) NOT NULL,actor_code varchar(20) NOT NULL);
IF OBJECT_ID(N'[app].workspace_requests',N'U') IS NULL
CREATE TABLE [app].workspace_requests(account_code varchar(20) NOT NULL,[key] varchar(100) NOT NULL,request_hash varchar(64) NOT NULL,created_at datetimeoffset(3) NOT NULL DEFAULT SYSUTCDATETIME(),PRIMARY KEY(account_code,[key]));
IF OBJECT_ID(N'[app].workspace_login_limits',N'U') IS NULL
CREATE TABLE [app].workspace_login_limits([key] varchar(64) NOT NULL PRIMARY KEY,attempts int NOT NULL,reset_at datetimeoffset(3) NOT NULL);
