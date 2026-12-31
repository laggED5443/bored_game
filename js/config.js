// Options passed to PeerJS for online play. Empty means its free public service.
// To use your own server: { host: 'example.com', port: 443, path: '/', secure: true }
export const peerOptions = {};

// Accounts. These values are public by design: firestore.rules is what protects people's data.
export const firebaseConfig = {
  apiKey: 'AIzaSyCCsaNEsAn3i_FsSiw-e47LtShRTaRwFPo',
  authDomain: 'bored-game-d1221.firebaseapp.com',
  projectId: 'bored-game-d1221',
  appId: '1:562683369236:web:8e4f03f999f7b37c461401',
};
export const emulators = null; // tests set { auth: 'http://127.0.0.1:9099', firestore: ['127.0.0.1', 8085] }
