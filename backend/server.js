require("dotenv").config();
const {app} = require('./src/app');
const PORT = process.env.SERVER_URL;
app.listen(PORT, () => {
    console.log(`Server running on SERVER_URL ${PORT}`);
});
