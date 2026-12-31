export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/login/index',
    'pages/role/select',
    'pages/join/index',
    'pages/chef/index',
    'pages/chef/kitchen',
    'pages/chef/categories',
    'pages/chef/ingredients',
    'pages/chef/dishes',
    'pages/chef/recipes',
    'pages/chef/invite',
    'pages/chef/bindings',
    'pages/chef/orders',
    'pages/chef/stats',
    'pages/dish/detail',
    'pages/dish/library',
    'pages/dish/ai',
    'pages/dish/edit',
    'pages/dish/template-detail',
    'pages/cook/pool',
    'pages/cook/submit',
    'pages/cook/detail',
    'pages/cook/flow',
    'pages/order/index',
    'pages/order/detail',
    'pages/community/index',
    'pages/community/detail',
    'pages/community/create',
    'pages/comment/create',
    'pages/health/index',
    'pages/health/detail',
    'pages/user/index'
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#FFFDF8',
    navigationBarTitleText: '开饭啦',
    navigationBarTextStyle: 'black',
    backgroundColor: '#FFFDF8'
  },
  tabBar: {
    color: '#626B65',
    selectedColor: '#A14327',
    backgroundColor: '#FFFDF8',
    borderStyle: 'white',
    list: [
      {
        pagePath: 'pages/index/index',
        text: '首页',
        iconPath: 'assets/tabbar/home.png',
        selectedIconPath: 'assets/tabbar/home-active.png'
      },
      {
        pagePath: 'pages/order/index',
        text: '预约',
        iconPath: 'assets/tabbar/order.png',
        selectedIconPath: 'assets/tabbar/order-active.png'
      },
      {
        pagePath: 'pages/community/index',
        text: '圈子',
        iconPath: 'assets/tabbar/dish.png',
        selectedIconPath: 'assets/tabbar/dish-active.png'
      },
      {
        pagePath: 'pages/user/index',
        text: '我的',
        iconPath: 'assets/tabbar/user.png',
        selectedIconPath: 'assets/tabbar/user-active.png'
      }
    ]
  }
})
