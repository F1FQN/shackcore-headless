# Premier login ShackCore : propose une seule fois la configuration.
# exec remplace le shell par l'assistant : a la fin, l'operateur appuie sur
# Entree pour fermer la fenetre et la session SSH se termine.
if [ -t 0 ] && [ -t 1 ] \
   && [ -z "${SHACKCORE_SKIP_ONBOARDING:-}" ] \
   && [ "$(id -u)" = "1001" ] \
   && [ -x /usr/local/bin/shackcore-setup ]; then
  if [ ! -e "$HOME/.config/shackcore/onboarding.done" ]; then
    exec env SHACKCORE_SKIP_ONBOARDING=1 SHACKCORE_FIRSTLOGIN=1 /usr/local/bin/shackcore-setup
  fi
fi
