const config = {
  appId: 'com.snakespuzzle.game',
  appName: 'Snakes Puzzle',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#0b1936',
      androidSplashResourceName: 'splash_emblem',
      showSpinner: false
    }
  }
};

export default config;
