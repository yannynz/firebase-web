clone o repositório 

- npm install

crie o arquivo firebaseConfig.js em public/firebaseConfig.js

```js
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js";

const firebaseConfig = {
  apiKey: "sua_chave_do_firebase",
  authDomain: "sua_chave_do_firebase",
  projectId: "sua_chave_do_firebase",
  storageBucket: "sua_chave_do_firebase",
  messagingSenderId: "sua_chave_do_firebase",
  appId: "sua_chave_do_firebase",
  measurementId: "sua_chave_do_firebase"
};

const app = initializeApp(firebaseConfig);

export { app, firebaseConfig };


```

rode com

- npm start
