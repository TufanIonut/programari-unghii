const POLISH = ['#c43a48', '#d98a9f', '#7a2540', '#dfb09c', '#a88cc0', '#f09a86', '#805248']

/** Nuanța de ojă a unui serviciu, după locul lui în listă. E doar decor, nu se alege și nu se salvează. */
export const polishFor = (index: number) => POLISH[index % POLISH.length]
