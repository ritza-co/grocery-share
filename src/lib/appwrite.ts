import { Client, Account, Databases, Query } from 'appwrite';
import { appwriteConfig } from '../../.appwrite/config.js';

const client = new Client();

client
  .setEndpoint(appwriteConfig.endpoint)
  .setProject(appwriteConfig.projectId);

export const account = new Account(client);
export const databases = new Databases(client);
export { Query };
export { client };

export const config = appwriteConfig;
