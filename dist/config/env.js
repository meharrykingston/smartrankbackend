import 'dotenv/config';
export const env = {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: Number(process.env.PORT ?? 8080),
    host: process.env.HOST ?? '0.0.0.0',
    frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',
    adminOrigin: process.env.ADMIN_ORIGIN ?? 'http://localhost:5173',
    mongodbUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017',
    mongodbDb: process.env.MONGODB_DB ?? 'smart_rank',
    supabaseUrl: process.env.SUPABASE_URL ?? '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    uploadDir: process.env.UPLOAD_DIR ?? 'uploads'
};
