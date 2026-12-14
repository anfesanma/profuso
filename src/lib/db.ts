import { MongoClient, ServerApiVersion, type Db } from "mongodb";
import { getSecret } from "astro:env/server";

const mongoUri = getSecret("MONGODB_URI");
const dbName = getSecret("MONGODB_DB_NAME") || "profuso";

if (!mongoUri) {
  throw new Error("MONGODB_URI is not set in .env");
}
const uri: string = mongoUri;

let cachedClient: MongoClient | null = null;
let cachedDb: Db | null = null;

export async function getDatabase(): Promise<Db> {
  try {
    // Checar si ya hay una conexión en caché
    if (cachedClient && cachedDb) {
      return cachedDb;
    }

    const client = new MongoClient(uri, {
      serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true
      },
      appName: "profuso-web", 
    });

    await client.connect();
    const db = client.db(dbName);

    cachedClient = client;
    cachedDb = db;

    return db;
  } catch (err) {
    console.error("Error connecting to MongoDB:", err);
    throw new Error("Failed to connect to MongoDB");
  }
}
