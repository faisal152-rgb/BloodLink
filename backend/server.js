const {app} = require('./src/app');
const SERVER_URL = process.env.SERVER_URL;
app.listen(SERVER_URL, () => {
    console.log(`Server running on SERVER_URL ${SERVER_URL}`);
});
