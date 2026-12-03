// Endereço do backend do Gather Buddy. É o mesmo que o app Android usa.
// Só é substituído por código deste próprio site (nos testes); nunca pela URL
// da página — um link não pode apontar o cliente pra outro servidor.
//
// legal: quem responde pelos dados e por onde falar com essa pessoa. Aparecem na
// política de privacidade e na página de exclusão de conta — ou seja, ficam
// públicos. Enquanto estiverem vazios, as duas páginas avisam que estão em
// preparação.
window.GatherBuddyConfig = window.GatherBuddyConfig || {
  apiBase: "https://gather-buddy-backend-460604659492.southamerica-east1.run.app",
  legal: {
    controller: "Daniel Bolsonaro Vaz Filho",
    contact: "danielfilho8@gmail.com"
  }
};
