# CliqDrop Frontend

Modern, responsive frontend for CliqDrop API built with React and Tailwind CSS.

## Features

- 📤 **Send Section**: Upload files or share text with timed access codes
- 📥 **Get Section**: Retrieve and download shared content using codes
- 🔒 **Secure**: API secret stored in environment variables
- 🎨 **Responsive**: Works perfectly on desktop, tablet, and mobile
- 🚫 **Rate Limit Protection**: Client ID is device-fingerprinted and unchangeable

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the root directory:

```env
# API Base URL - Your deployed backend URL
VITE_API_BASE_URL=http://localhost:8080/api

# API Secret - Get this from your backend administrator
VITE_API_SECRET=your_secret_key_here
```

**Important**: 
- Replace `your_secret_key_here` with the actual API secret provided by your backend administrator
- For production, set these variables in your hosting platform (Vercel, Netlify, etc.)
- Never commit `.env` file to version control

### 3. Run Development Server

```bash
npm run dev
```

The app will be available at `http://localhost:5173`

### 4. Build for Production

```bash
npm run build
```

The built files will be in the `dist` directory.

## How It Works

### Client ID Generation

The frontend automatically generates a **persistent, unchangeable client ID** based on device fingerprinting. This includes:
- Screen resolution
- Timezone
- Language
- Platform
- User agent
- Hardware concurrency

This ensures users cannot bypass rate limits by changing their client ID, even if they:
- Clear browser cache
- Use incognito mode
- Delete localStorage

### API Integration

All API requests automatically include:
- `x-api-secret`: From `VITE_API_SECRET` environment variable
- `x-client-id`: Auto-generated device fingerprint (unchangeable)

### Rate Limits

The backend enforces rate limits per client ID:
- **Text Shares**: 60 per minute
- **File Uploads**: 1 GB per hour
- **Receive/Download**: 60 per minute

Since client IDs are device-fingerprinted and unchangeable, users cannot bypass these limits.

## Project Structure

```
cliqdrop_UI/
├── src/
│   ├── App.jsx          # Main application component
│   ├── App.css           # Tailwind CSS import
│   ├── utils/
│   │   └── clientId.js   # Device fingerprinting for client ID
│   └── ...
├── .env                  # Environment variables (create this)
├── .env.example          # Example environment variables
└── package.json
```

## Deployment

### Vercel

1. Push your code to GitHub
2. Import project in Vercel
3. Add environment variables in Vercel dashboard:
   - `VITE_API_BASE_URL`
   - `VITE_API_SECRET`
4. Deploy

### Netlify

1. Push your code to GitHub
2. Import project in Netlify
3. Add environment variables in Netlify dashboard
4. Deploy

### Other Platforms

Set the environment variables in your hosting platform's dashboard before building.

## Security Notes

- ✅ API secret is stored in environment variables (not in code)
- ✅ Client ID is device-fingerprinted and cannot be changed by users
- ✅ All API requests include required authentication headers
- ✅ Rate limits are enforced per device (client ID)

## Troubleshooting

### "API secret not configured" error

Make sure you've created a `.env` file with `VITE_API_SECRET` set.

### Rate limit errors

Rate limits are enforced per device. If you hit a limit, wait for the time window to reset (1 minute for text/receive, 1 hour for file uploads).

### Client ID issues

The client ID is automatically generated and cannot be changed. It's based on your device characteristics, so it will be consistent across sessions on the same device.

## License

ISC
