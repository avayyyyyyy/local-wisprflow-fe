# Local WisprFlow

![image](/image.png)

Voice interaction overlay for macOS.

## Setup

```bash
# Install dependencies
pnpm install

# Development
pnpm dev

# Build app
pnpm dist:mac
```

### Permissions

Grant **Accessibility** and **Input Monitoring** permissions in System Preferences → Security & Privacy.

## Shortcuts

- **Ctrl + Space** - Start/stop voice recording

## Scripts

- `pnpm dev` - Run in development mode
- `pnpm build` - Compile TypeScript
- `pnpm watch` - Watch mode
- `pnpm dist:mac` - Build macOS app
